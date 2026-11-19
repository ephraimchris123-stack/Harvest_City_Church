
'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

const inviteSchema = z.object({
  email: z.string().email().max(254),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
  roleId: z.string().uuid(),
  branchId: z.string().uuid().optional(),
});

const editSchema = z.object({
  userId: z.string().uuid(),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
  roleId: z.string().uuid(),
  branchId: z.string().uuid().optional(),
});

async function getAdminContext() {
  const supabase = await createClient();

  const {
    data: { user: actor },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !actor) {
    return { error: 'Your session has expired. Please sign in again.' };
  }

  const admin = createAdminClient();

  const { data: actorProfile, error: profileError } = await admin
    .from('user_profiles')
    .select('organization_id, is_active')
    .eq('id', actor.id)
    .single();

  if (profileError || !actorProfile?.is_active) {
    return { error: 'Your church account is inactive or unavailable.' };
  }

  const [{ data: canManage }, { data: canAssign }] = await Promise.all([
    supabase.rpc('hccms_has_permission', {
      required_permission: 'users.manage',
      target_branch: null,
    }),
    supabase.rpc('hccms_has_permission', {
      required_permission: 'roles.assign',
      target_branch: null,
    }),
  ]);

  if (canManage !== true || canAssign !== true) {
    return { error: 'You are not authorised to manage users.' };
  }

  const { data: assignments, error: assignmentsError } = await admin
    .from('user_role_assignments')
    .select('roles!inner(code)')
    .eq('user_id', actor.id);

  if (assignmentsError) {
    return { error: 'Could not verify administrator privileges.' };
  }

  const isSuperAdmin = (assignments ?? []).some(
    (assignment: any) => assignment.roles?.code === 'super_admin'
  );

  return {
    supabase,
    admin,
    actor,
    actorProfile,
    isSuperAdmin,
  };
}

async function validateRoleAndBranch(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  roleId: string,
  branchId: string | undefined,
  isSuperAdmin: boolean
) {
  const { data: role, error: roleError } = await admin
    .from('roles')
    .select('id, code, name, allow_organization_wide')
    .eq('id', roleId)
    .single();

  if (roleError || !role) {
    return { error: 'The selected role is invalid.' };
  }

  if (
    ['super_admin', 'church_admin', 'senior_pastor'].includes(role.code) &&
    !isSuperAdmin
  ) {
    return {
      error: 'Only a Super Admin may assign elevated organisation-wide roles.',
    };
  }

  if (role.allow_organization_wide && branchId) {
    return { error: 'This role must not be assigned to a branch.' };
  }

  if (!role.allow_organization_wide && !branchId) {
    return { error: 'Select a branch for this role.' };
  }

  if (branchId) {
    const { data: branch, error: branchError } = await admin
      .from('branches')
      .select('id')
      .eq('id', branchId)
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .single();

    if (branchError || !branch) {
      return { error: 'The selected branch is invalid.' };
    }
  }

  return { role };
}

export async function inviteChurchUser(formData: FormData) {
  const parsed = inviteSchema.safeParse({
    email: formData.get('email'),
    fullName: formData.get('fullName'),
    phone: formData.get('phone') || undefined,
    roleId: formData.get('roleId'),
    branchId: formData.get('branchId') || undefined,
  });

  if (!parsed.success) {
    return { error: 'Please provide valid user details.' };
  }

  const input = parsed.data;
  const context = await getAdminContext();

  if ('error' in context) return context;

  const { admin, actor, actorProfile, isSuperAdmin } = context;

  const validated = await validateRoleAndBranch(
    admin,
    actorProfile.organization_id,
    input.roleId,
    input.branchId,
    isSuperAdmin
  );

  if ('error' in validated) return validated;

  const { data: invitation, error: invitationError } =
    await admin.auth.admin.inviteUserByEmail(input.email, {
      data: { full_name: input.fullName },
    });

  if (invitationError || !invitation.user) {
    return {
      error: invitationError?.message ?? 'The invitation could not be created.',
    };
  }

  const newUserId = invitation.user.id;

  const { error: profileError } = await admin
    .from('user_profiles')
    .insert({
      id: newUserId,
      organization_id: actorProfile.organization_id,
      full_name: input.fullName,
      phone: input.phone || null,
      is_active: true,
    });

  if (profileError) {
    await admin.auth.admin.deleteUser(newUserId);
    return { error: 'Could not create the church profile. Invitation rolled back.' };
  }

  const { error: assignmentError } = await admin
    .from('user_role_assignments')
    .insert({
      user_id: newUserId,
      role_id: validated.role.id,
      branch_id: input.branchId || null,
      assigned_by: actor.id,
    });

  if (assignmentError) {
    await admin.from('user_profiles').delete().eq('id', newUserId);
    await admin.auth.admin.deleteUser(newUserId);
    return { error: 'Could not assign the role. Invitation rolled back.' };
  }

  revalidatePath('/users');

  return { success: `Invitation sent to ${input.email}.` };
}

export async function updateChurchUser(formData: FormData) {
  const parsed = editSchema.safeParse({
    userId: formData.get('userId'),
    fullName: formData.get('fullName'),
    phone: formData.get('phone') || undefined,
    roleId: formData.get('roleId'),
    branchId: formData.get('branchId') || undefined,
  });

  if (!parsed.success) {
    return { error: 'Please provide valid user details.' };
  }

  const input = parsed.data;
  const context = await getAdminContext();

  if ('error' in context) return context;

  const { admin, actor, actorProfile, isSuperAdmin } = context;

  if (input.userId === actor.id) {
    return { error: 'You cannot change your own role or branch assignment.' };
  }

  const { data: target, error: targetError } = await admin
    .from('user_profiles')
    .select('id, organization_id, is_active')
    .eq('id', input.userId)
    .eq('organization_id', actorProfile.organization_id)
    .single();

  if (targetError || !target) {
    return { error: 'User not found in your organisation.' };
  }

  const { data: targetAssignments, error: targetAssignmentsError } = await admin
    .from('user_role_assignments')
    .select('id, role_id, branch_id, roles!inner(code)')
    .eq('user_id', target.id);

  if (targetAssignmentsError || !targetAssignments?.length) {
    return { error: 'Could not retrieve the user role assignment.' };
  }

  if (targetAssignments.length !== 1) {
    return {
      error: 'This user has multiple role assignments. Manage them separately.',
    };
  }

  const targetIsElevated = targetAssignments.some(
    (assignment: any) =>
      ['super_admin', 'church_admin', 'senior_pastor'].includes(
        assignment.roles?.code
      )
  );

  if (targetIsElevated && !isSuperAdmin) {
    return {
      error: 'Only a Super Admin may modify an elevated administrator.',
    };
  }

  const validated = await validateRoleAndBranch(
    admin,
    actorProfile.organization_id,
    input.roleId,
    input.branchId,
    isSuperAdmin
  );

  if ('error' in validated) return validated;

  const currentAssignment = targetAssignments[0];

  const { error: profileUpdateError } = await admin
    .from('user_profiles')
    .update({
      full_name: input.fullName,
      phone: input.phone || null,
    })
    .eq('id', target.id);

  if (profileUpdateError) {
    return { error: 'Could not update the user profile.' };
  }

  const { error: assignmentUpdateError } = await admin
    .from('user_role_assignments')
    .update({
      role_id: validated.role.id,
      branch_id: input.branchId || null,
      assigned_by: actor.id,
    })
    .eq('id', currentAssignment.id);

  if (assignmentUpdateError) {
    return {
      error: 'Profile updated, but role assignment failed. Please retry.',
    };
  }

  revalidatePath('/users');

  return { success: 'User details and role updated successfully.' };
}

export async function setChurchUserActive(formData: FormData) {
  const userId = String(formData.get('userId') || '');
  const active = String(formData.get('active') || '') === 'true';

  if (!z.string().uuid().safeParse(userId).success) {
    return { error: 'Invalid user ID.' };
  }

  const context = await getAdminContext();

  if ('error' in context) return context;

  const { admin, actor, actorProfile, isSuperAdmin } = context;

  if (userId === actor.id && !active) {
    return { error: 'You cannot deactivate your own account.' };
  }

  const { data: target, error: targetError } = await admin
    .from('user_profiles')
    .select('id, organization_id, is_active')
    .eq('id', userId)
    .eq('organization_id', actorProfile.organization_id)
    .single();

  if (targetError || !target) {
    return { error: 'User not found in your organisation.' };
  }

  const { data: targetAssignments, error: assignmentError } = await admin
    .from('user_role_assignments')
    .select('roles!inner(code)')
    .eq('user_id', userId);

  if (assignmentError) {
    return { error: 'Could not verify the target user privileges.' };
  }

  const targetIsElevated = (targetAssignments ?? []).some(
    (assignment: any) =>
      ['super_admin', 'church_admin', 'senior_pastor'].includes(
        assignment.roles?.code
      )
  );

  if (targetIsElevated && !isSuperAdmin) {
    return {
      error: 'Only a Super Admin may deactivate an elevated administrator.',
    };
  }

  const { error: profileUpdateError } = await admin
    .from('user_profiles')
    .update({ is_active: active })
    .eq('id', userId);

  if (profileUpdateError) {
    return { error: 'Could not update account status.' };
  }

  const { error: authUpdateError } = await admin.auth.admin.updateUserById(
    userId,
    {
      ban_duration: active ? 'none' : '876000h',
    }
  );

  if (authUpdateError) {
    await admin
      .from('user_profiles')
      .update({ is_active: target.is_active })
      .eq('id', userId);

    return {
      error: 'Could not update authentication status. Profile change rolled back.',
    };
  }

  revalidatePath('/users');

  return {
    success: active
      ? 'User account activated successfully.'
      : 'User account deactivated successfully.',
  };
}
