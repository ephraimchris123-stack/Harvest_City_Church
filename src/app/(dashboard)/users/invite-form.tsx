
'use client';

import { useState, useTransition } from 'react';
import { inviteChurchUser } from './actions';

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

export function InviteForm({
  roles,
  branches,
}: {
  roles: Role[];
  branches: Branch[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');
  const [selectedRole, setSelectedRole] = useState('');

  const selectedRoleDetails = roles.find(
    (role) => role.id === selectedRole
  );

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);

    setMessage('');

    startTransition(async () => {
      const result = await inviteChurchUser(formData);

      if ('success' in result && typeof result.success === 'string') {
        setMessageType('success');
        setMessage(result.success);
        form.reset();
        setSelectedRole('');
        setIsOpen(false);
        return;
      }

      setMessageType('error');
      setMessage(
        'error' in result && typeof result.error === 'string'
          ? result.error
          : 'The invitation could not be completed.'
      );
    });
  }

  return (
    <section className="rounded-2xl border border-[#e8ede8] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-semibold text-[#183b2c]">
            Invite a church user
          </h2>
          <p className="mt-1 text-sm text-[#718078]">
            Send an email invitation and assign system access.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="rounded-lg bg-[#123d2c] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1b513b]"
        >
          {isOpen ? 'Close form' : '+ Invite user'}
        </button>
      </div>

      {message && (
        <div
          className={`mx-5 mb-4 rounded-lg p-3 text-sm ${
            messageType === 'success'
              ? 'bg-green-50 text-green-800'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {message}
        </div>
      )}

      {isOpen && (
        <form onSubmit={handleSubmit} className="border-t border-[#e8ede8] p-5">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-[#183b2c]">
                Full name *
              </label>
              <input
                name="fullName"
                type="text"
                required
                minLength={2}
                maxLength={120}
                placeholder="Enter full name"
                className="w-full rounded-lg border border-[#dce4dc] px-4 py-3 text-sm outline-none focus:border-[#b08b34]"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-[#183b2c]">
                Email address *
              </label>
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                placeholder="user@example.com"
                className="w-full rounded-lg border border-[#dce4dc] px-4 py-3 text-sm outline-none focus:border-[#b08b34]"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-[#183b2c]">
                Phone number
              </label>
              <input
                name="phone"
                type="tel"
                maxLength={30}
                placeholder="e.g. 024 XXX XXXX"
                className="w-full rounded-lg border border-[#dce4dc] px-4 py-3 text-sm outline-none focus:border-[#b08b34]"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-[#183b2c]">
                System role *
              </label>
              <select
                name="roleId"
                required
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value)}
                className="w-full rounded-lg border border-[#dce4dc] bg-white px-4 py-3 text-sm outline-none focus:border-[#b08b34]"
              >
                <option value="">Select a role</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>

            {!selectedRoleDetails?.allow_organization_wide && (
              <div className="md:col-span-2">
                <label className="mb-2 block text-sm font-medium text-[#183b2c]">
                  Assigned branch *
                </label>
                <select
                  name="branchId"
                  required
                  defaultValue=""
                  className="w-full rounded-lg border border-[#dce4dc] bg-white px-4 py-3 text-sm outline-none focus:border-[#b08b34]"
                >
                  <option value="">Select a branch</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              disabled={isPending}
              className="rounded-lg border border-[#dce4dc] px-5 py-2.5 text-sm text-[#52645a] hover:bg-[#f5f7f5]"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-[#123d2c] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#1b513b] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPending ? 'Sending invitation...' : 'Send invitation'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
