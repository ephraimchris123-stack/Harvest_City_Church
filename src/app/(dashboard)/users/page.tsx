
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { InviteForm } from './invite-form';
import UserActions from './user-actions';

export default async function UsersPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  // Check organisation-wide user visibility.
  const { data: orgWideAccess } = await supabase.rpc(
    'hccms_has_permission',
    {
      required_permission: 'users.view',
      target_branch: null,
    }
  );

  let canView = orgWideAccess === true;

  // Check branch-scoped visibility where necessary.
  if (!canView) {
    const { data: branches } = await supabase
      .from('branches')
      .select('id')
      .eq('is_active', true);

    for (const branch of branches ?? []) {
      const { data: branchAccess } = await supabase.rpc(
        'hccms_has_permission',
        {
          required_permission: 'users.view',
          target_branch: branch.id,
        }
      );

      if (branchAccess === true) {
        canView = true;
        break;
      }
    }
  }

  if (!canView) {
    return (
      <main className="min-h-screen bg-[#f5f7f5] p-8">
        <h1 className="text-2xl font-semibold text-[#183b2c]">
          User Management
        </h1>

        <p className="mt-3 text-sm text-red-700">
          You do not have permission to view system users.
        </p>
      </main>
    );
  }

  // Management requires both permissions.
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

  const canManageUsers = canManage === true && canAssign === true;

  const { data: profiles, error } = await supabase
    .from('user_profiles')
    .select('id, full_name, phone, is_active, created_at')
    .order('created_at', { ascending: false });

  let roles: {
    id: string;
    code: string;
    name: string;
    allow_organization_wide: boolean;
  }[] = [];

  let availableBranches: {
    id: string;
    name: string;
  }[] = [];

  if (canManageUsers) {
    const [{ data: roleData }, { data: branchData }] = await Promise.all([
      supabase
        .from('roles')
        .select('id, code, name, allow_organization_wide')
        .order('name'),

      supabase
        .from('branches')
        .select('id, name')
        .eq('is_active', true)
        .order('name'),
    ]);

    roles = roleData ?? [];
    availableBranches = branchData ?? [];
  }

  return (
    <main className="min-h-screen bg-[#f5f7f5] p-5 md:p-8">
      <header>
        <p className="text-xs font-semibold tracking-[.18em] text-[#b08b34]">
          SYSTEM ADMINISTRATION
        </p>

        <h1 className="mt-2 text-3xl font-semibold text-[#183b2c]">
          User Management
        </h1>

        <p className="mt-1 text-sm text-[#718078]">
          Manage church system accounts, roles and branch access.
        </p>
      </header>

      {canManageUsers && (
        <div className="mt-7">
          <InviteForm
            roles={roles}
            branches={availableBranches}
          />
        </div>
      )}

      <section className="mt-7 overflow-hidden rounded-2xl border border-[#e8ede8] bg-white">
        <div className="border-b border-[#e8ede8] p-5">
          <h2 className="font-semibold text-[#183b2c]">
            Registered users ({profiles?.length ?? 0})
          </h2>
        </div>

        {error ? (
          <p className="p-5 text-sm text-red-700">
            Could not load user accounts: {error.message}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#f8faf8] text-xs text-[#718078]">
                <tr>
                  <th className="px-5 py-3">Full name</th>
                  <th className="px-5 py-3">Phone</th>
                  <th className="px-5 py-3">Account status</th>
                  <th className="px-5 py-3">Date created</th>

                  {canManageUsers && (
                    <th className="px-5 py-3">Actions</th>
                  )}
                </tr>
              </thead>

              <tbody>
                {(profiles ?? []).map((profile) => (
                  <tr
                    key={profile.id}
                    className="border-t border-[#edf0ed]"
                  >
                    <td className="px-5 py-4 font-medium text-[#183b2c]">
                      {profile.full_name || 'Unnamed user'}
                    </td>

                    <td className="px-5 py-4 text-[#718078]">
                      {profile.phone || '—'}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={
                          profile.is_active
                            ? 'rounded-full bg-green-50 px-3 py-1 text-xs text-green-700'
                            : 'rounded-full bg-red-50 px-3 py-1 text-xs text-red-700'
                        }
                      >
                        {profile.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-[#718078]">
                      {new Date(
                        profile.created_at
                      ).toLocaleDateString()}
                    </td>

                    {canManageUsers && (
                      <td className="px-5 py-4">
                        <UserActions
                          userId={profile.id}
                          fullName={profile.full_name || ''}
                          phone={profile.phone}
                          isActive={profile.is_active}
                          roles={roles}
                          branches={availableBranches}
                        />
                      </td>
                    )}
                  </tr>
                ))}

                {profiles?.length === 0 && (
                  <tr>
                    <td
                      colSpan={canManageUsers ? 5 : 4}
                      className="px-5 py-10 text-center text-[#718078]"
                    >
                      No user profiles found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
