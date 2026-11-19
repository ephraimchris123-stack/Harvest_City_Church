'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createModuleRecord, updateModuleStatus } from './actions';

type Member = Record<string, any>;
type Branch = { id: string; name: string };

const input =
  'w-full rounded-xl border border-[#dfe7df] bg-white px-3 py-2.5 text-sm text-[#183b2c] outline-none transition focus:border-[#1d6545] focus:ring-2 focus:ring-[#1d6545]/10';

const label = 'block text-xs font-medium text-[#607067]';

const statuses = [
  { value: 'active', label: 'Active' },
  { value: 'visitor', label: 'Visitor' },
  { value: 'transferred', label: 'Transferred' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'deceased', label: 'Deceased' },
];

const statusStyle: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700',
  visitor: 'bg-blue-50 text-blue-700',
  transferred: 'bg-amber-50 text-amber-700',
  inactive: 'bg-gray-100 text-gray-600',
  deceased: 'bg-slate-100 text-slate-600',
};

export function MembersWorkspace({
  rows,
  branches,
  canCreate,
}: {
  rows: Member[];
  branches: Branch[];
  canCreate: boolean;
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const filtered = useMemo(() => {
    return rows.filter((member) => {
      const query = search.toLowerCase();

      const searchable = [
        member.member_number,
        member.first_name,
        member.last_name,
        member.other_names,
        member.phone,
        member.email,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesSearch = !query || searchable.includes(query);
      const matchesBranch =
        !branchFilter || member.branch_id === branchFilter;
      const matchesStatus =
        !statusFilter || member.membership_status === statusFilter;

      return matchesSearch && matchesBranch && matchesStatus;
    });
  }, [rows, search, branchFilter, statusFilter]);

  const activeCount = rows.filter(
    (m) => m.membership_status === 'active',
  ).length;

  const visitorCount = rows.filter(
    (m) => m.membership_status === 'visitor',
  ).length;

  const inactiveCount = rows.filter(
    (m) =>
      m.membership_status === 'inactive' ||
      m.membership_status === 'transferred' ||
      m.membership_status === 'deceased',
  ).length;

  function submit(formData: FormData) {
    setError('');
    setNotice('');

    startTransition(async () => {
      const result = await createModuleRecord('members', formData);

      if (result.error) {
        setError(result.error);
        return;
      }

      setNotice('Member registered successfully.');
      setShowForm(false);
      router.refresh();
    });
  }

  function changeStatus(id: string, value: string) {
    setError('');

    startTransition(async () => {
      const result = await updateModuleStatus('members', id, value);

      if (result.error) {
        setError(result.error);
        return;
      }

      setNotice('Membership status updated.');
      router.refresh();
    });
  }

  return (
    <main className="min-h-screen bg-[#f5f7f5] p-5 md:p-8">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-[.18em] text-[#b08b34]">
              CHURCH MEMBERSHIP
            </p>

            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#183b2c]">
              Members
            </h1>

            <p className="mt-1 text-sm text-[#718078]">
              Manage membership records, contacts and church affiliation.
            </p>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => setShowForm(!showForm)}
              className="rounded-xl bg-[#1d6545] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#174d35]"
            >
              {showForm ? 'Close Registration' : '+ Register Member'}
            </button>
          )}
        </header>

        {/* Messages */}
        {(error || notice) && (
          <div
            className={`mt-5 rounded-xl border p-4 text-sm ${
              error
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-green-200 bg-green-50 text-green-800'
            }`}
          >
            {error || notice}
          </div>
        )}

        {/* Statistics */}
        <section className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard title="Total Members" value={rows.length} />
          <StatCard title="Active Members" value={activeCount} />
          <StatCard title="Visitors" value={visitorCount} />
          <StatCard title="Other Statuses" value={inactiveCount} />
        </section>

        {/* Registration */}
        {showForm && canCreate && (
          <section className="mt-7 rounded-2xl border border-[#e8ede8] bg-white p-5 shadow-sm md:p-7">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-[#183b2c]">
                New Member Registration
              </h2>

              <p className="mt-1 text-sm text-[#718078]">
                Enter the member's information below.
              </p>
            </div>

            <form action={submit} className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              <label className={label}>
                Branch *
                <select name="branch_id" className={input} required>
                  <option value="">Select branch</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className={label}>
                First Name *
                <input name="first_name" className={input} required />
              </label>

              <label className={label}>
                Last Name *
                <input name="last_name" className={input} required />
              </label>

              <label className={label}>
                Other Names
                <input name="other_names" className={input} />
              </label>

              <label className={label}>
                Member Number
                <input
                  name="member_number"
                  className={input}
                  placeholder="Auto-generated if empty"
                />
              </label>

              <label className={label}>
                Gender
                <select name="gender" className={input}>
                  <option value="not_specified">Not specified</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </label>

              <label className={label}>
                Date of Birth
                <input name="date_of_birth" type="date" className={input} />
              </label>

              <label className={label}>
                Phone Number
                <input name="phone" type="tel" className={input} />
              </label>

              <label className={label}>
                Email Address
                <input name="email" type="email" className={input} />
              </label>

              <label className={label}>
                Membership Date
                <input name="membership_date" type="date" className={input} />
              </label>

              <label className={label}>
                Membership Status
                <select name="membership_status" className={input}>
                  {statuses.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className={label}>
                Baptism Status
                <select name="baptism_status" className={input}>
                  <option value="unknown">Unknown</option>
                  <option value="baptized">Baptized</option>
                  <option value="not_baptized">Not baptized</option>
                </select>
              </label>

              <label className={label}>
                Emergency Contact Name
                <input name="emergency_contact_name" className={input} />
              </label>

              <label className={label}>
                Emergency Contact Phone
                <input name="emergency_contact_phone" type="tel" className={input} />
              </label>

              <label className={`${label} md:col-span-2 xl:col-span-3`}>
                Residential Address
                <textarea
                  name="residential_address"
                  rows={2}
                  className={input}
                />
              </label>

              <div className="flex flex-wrap gap-3 md:col-span-2 xl:col-span-3">
                <button
                  disabled={busy}
                  type="submit"
                  className="rounded-xl bg-[#1d6545] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy ? 'Saving Member...' : 'Save Member'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-[#dfe7df] px-6 py-3 text-sm font-medium text-[#607067]"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Directory */}
        <section className="mt-7 rounded-2xl border border-[#e8ede8] bg-white p-5 shadow-sm md:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#183b2c]">
                Members Directory
              </h2>

              <p className="mt-1 text-sm text-[#718078]">
                {filtered.length} records matching your filters
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, ID, phone..."
                className={input}
              />

              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className={input}
              >
                <option value="">All Branches</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={input}
              >
                <option value="">All Statuses</option>
                {statuses.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#e8ede8] text-xs text-[#87938b]">
                  <th className="py-3 pr-4">Member</th>
                  <th className="py-3 pr-4">Member ID</th>
                  <th className="py-3 pr-4">Contact</th>
                  <th className="py-3 pr-4">Branch</th>
                  <th className="py-3 pr-4">Joined</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Actions</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map((member) => {
                  const branch = branches.find(
                    (b) => b.id === member.branch_id,
                  );

                  const fullName = [
                    member.first_name,
                    member.other_names,
                    member.last_name,
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <tr
                      key={member.id}
                      className="border-b border-[#f0f3f0] transition hover:bg-[#fafcfb]"
                    >
                      <td className="py-4 pr-4">
                        <div className="font-medium text-[#183b2c]">
                          {fullName}
                        </div>
                        <div className="mt-1 text-xs text-[#87938b]">
                          {member.gender || 'Gender not specified'}
                        </div>
                      </td>

                      <td className="py-4 pr-4 font-mono text-xs text-[#607067]">
                        {member.member_number}
                      </td>

                      <td className="py-4 pr-4">
                        <div>{member.phone || '—'}</div>
                        <div className="mt-1 text-xs text-[#87938b]">
                          {member.email || ''}
                        </div>
                      </td>

                      <td className="py-4 pr-4">
                        {branch?.name || '—'}
                      </td>

                      <td className="py-4 pr-4 text-[#607067]">
                        {member.membership_date
                          ? new Date(member.membership_date).toLocaleDateString()
                          : '—'}
                      </td>

                      <td className="py-4 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            statusStyle[member.membership_status] ||
                            'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {member.membership_status || 'Unknown'}
                        </span>
                      </td>

                      <td className="py-4">
                        <select
                          disabled={busy}
                          value={member.membership_status}
                          onChange={(e) =>
                            changeStatus(member.id, e.target.value)
                          }
                          className="rounded-lg border border-[#dfe7df] bg-white px-2 py-1.5 text-xs outline-none focus:border-[#1d6545]"
                        >
                          {statuses.map((status) => (
                            <option
                              key={status.value}
                              value={status.value}
                            >
                              {status.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filtered.length === 0 && (
              <div className="py-16 text-center">
                <p className="font-medium text-[#183b2c]">
                  No members found
                </p>
                <p className="mt-2 text-sm text-[#87938b]">
                  Try changing your search or filters.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function StatCard({
  title,
  value,
}: {
  title: string;
  value: number;
}) {
  return (
    <div className="rounded-2xl border border-[#e8ede8] bg-white p-5 shadow-sm">
      <p className="text-sm text-[#718078]">{title}</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-[#183b2c]">
        {value.toLocaleString()}
      </p>
    </div>
  );
}