
'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  updateChurchUser,
  setChurchUserActive,
} from './actions';

type Role = {
  id: string;
  code: string;
  name: string;
  allow_organization_wide: boolean;
};

type Branch = {
  id: string;
  name: string;
};

type UserActionsProps = {
  userId: string;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  roles: Role[];
  branches: Branch[];
};

export default function UserActions({
  userId,
  fullName,
  phone,
  isActive,
  roles,
  branches,
}: UserActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(fullName);
  const [phoneNumber, setPhoneNumber] = useState(phone ?? '');
  const [roleId, setRoleId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [message, setMessage] = useState('');

  const selectedRole = roles.find((role) => role.id === roleId);

  function handleEditSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage('');

    const formData = new FormData();
    formData.set('userId', userId);
    formData.set('fullName', name);
    formData.set('phone', phoneNumber);
    formData.set('roleId', roleId);

    if (branchId) {
      formData.set('branchId', branchId);
    }

    startTransition(async () => {
      const result = await updateChurchUser(formData);

      if ('error' in result) {
        setMessage(result.error ?? 'An unexpected error occurred.');
        return;
      }

      setIsEditing(false);
      setMessage('User updated successfully.');
      router.refresh();
    });
  }

  function handleStatusChange() {
    const action = isActive ? 'deactivate' : 'activate';

    if (
      !window.confirm(
        `Are you sure you want to ${action} ${fullName}'s account?`
      )
    ) {
      return;
    }

    const formData = new FormData();
    formData.set('userId', userId);
    formData.set('active', String(!isActive));

    startTransition(async () => {
      const result = await setChurchUserActive(formData);

      if ('error' in result) {
  setMessage(result.error ?? 'An unexpected error occurred.');
  return;
}

      setMessage(
  isActive
    ? 'User account deactivated successfully.'
    : 'User account activated successfully.'
);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setName(fullName);
          setPhoneNumber(phone ?? '');
          setRoleId('');
          setBranchId('');
          setMessage('');
          setIsEditing(true);
        }}
        disabled={isPending}
        className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50"
      >
        Edit
      </button>

      <button
        type="button"
        onClick={handleStatusChange}
        disabled={isPending}
        className={`rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 ${
          isActive
            ? 'bg-red-50 text-red-700 hover:bg-red-100'
            : 'bg-green-50 text-green-700 hover:bg-green-100'
        }`}
      >
        {isPending
          ? 'Processing...'
          : isActive
            ? 'Deactivate'
            : 'Activate'}
      </button>

      {message && (
        <p className="w-full text-xs text-gray-600">
          {message}
        </p>
      )}

      {isEditing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-gray-900">
                Edit User
              </h2>

              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="rounded-lg px-3 py-1 text-gray-500 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Full Name
                </label>

                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={120}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Phone Number
                </label>

                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  maxLength={30}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Role
                </label>

                <select
                  value={roleId}
                  onChange={(e) => {
                    setRoleId(e.target.value);
                    setBranchId('');
                  }}
                  required
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="">Select role</option>

                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedRole &&
                !selectedRole.allow_organization_wide && (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Branch
                    </label>

                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      required
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="">Select branch</option>

                      {branches.map((branch) => (
                        <option
                          key={branch.id}
                          value={branch.id}
                        >
                          {branch.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              {message && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {message}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  disabled={isPending}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isPending || !roleId}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
