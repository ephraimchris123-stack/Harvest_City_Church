
'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  createChurchService,
  recordServiceCollection,
} from './actions';

type Branch = {
  id: string;
  name: string;
};

type Service = {
  id: string;
  name: string;
  service_type: string;
  starts_at: string;
};

const serviceTypes = [
  ['sunday_service', 'Sunday Service'],
  ['midweek_service', 'Midweek Service'],
  ['prayer_meeting', 'Prayer Meeting'],
  ['conference', 'Conference'],
  ['special_programme', 'Special Programme'],
  ['other', 'Other'],
];

const inputClass =
  'mt-1 w-full rounded-xl border border-[#dfe7df] bg-white px-3 py-3 text-sm outline-none focus:border-[#1d6545] focus:ring-2 focus:ring-[#1d6545]/10';

const buttonClass =
  'rounded-xl bg-[#1d6545] px-5 py-3 text-sm font-semibold text-white hover:bg-[#164c34] disabled:opacity-50';

export function ServiceCollections({
  branches,
  services,
}: {
  branches: Branch[];
  services: Service[];
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [tithes, setTithes] = useState('');
  const [offerings, setOfferings] = useState('');

  const total = (Number(tithes) || 0) + (Number(offerings) || 0);

  function handleService(formData: FormData) {
    setMessage('');
    setError('');

    startTransition(async () => {
      const result = await createChurchService(formData);

      if (result.error) {
        setError(result.error);
        return;
      }

      setMessage('Church service created successfully.');
      router.refresh();
    });
  }

  function handleCollection(formData: FormData) {
    setMessage('');
    setError('');

    startTransition(async () => {
      const result = await recordServiceCollection(formData);

      if (result.error) {
        setError(result.error);
        return;
      }

      setMessage('Collection recorded and posted successfully.');
      setTithes('');
      setOfferings('');
      router.refresh();
    });
  }

  return (
    <section className="mt-6 space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
        >
          {message}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        {/* CREATE SERVICE */}
        <div className="rounded-2xl border border-[#e8ede8] bg-white p-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#b08b34]">
              SERVICE MANAGEMENT
            </p>
            <h2 className="mt-2 text-xl font-semibold text-[#183b2c]">
              Create Church Service
            </h2>
            <p className="mt-1 text-sm text-[#718078]">
              Schedule a service before recording its collections.
            </p>
          </div>

          <form action={handleService} className="mt-6 space-y-4">
            <div>
              <label className="text-sm font-medium">Service name</label>
              <input
                name="name"
                required
                placeholder="e.g. Sunday Worship Service"
                className={inputClass}
              />
            </div>

            <div>
              <label className="text-sm font-medium">Service category</label>
              <select name="service_type" required className={inputClass}>
                <option value="">Select category</option>
                {serviceTypes.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-sm font-medium">Date and time</label>
              <input
                type="datetime-local"
                name="starts_at"
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className="text-sm font-medium">Church branch</label>
              <select name="branch_id" required className={inputClass}>
                <option value="">Select branch</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
              {branches.length === 0 && (
                <p className="mt-2 text-xs text-red-600">
                  No accessible branches were found.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || branches.length === 0}
              className={buttonClass}
            >
              {busy ? 'Processing...' : 'Create Service'}
            </button>
          </form>
        </div>

        {/* RECORD COLLECTION */}
        <div className="rounded-2xl border border-[#e8ede8] bg-white p-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#b08b34]">
              CHURCH INCOME
            </p>
            <h2 className="mt-2 text-xl font-semibold text-[#183b2c]">
              Record Service Collection
            </h2>
            <p className="mt-1 text-sm text-[#718078]">
              Record combined service totals, not individual member giving.
            </p>
          </div>

          <form action={handleCollection} className="mt-6 space-y-4">
            <div>
              <label className="text-sm font-medium">Church service</label>
              <select
                name="service_id"
                required
                className={inputClass}
                defaultValue=""
              >
                <option value="">Select service</option>
                {services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name} —{' '}
                    {new Date(service.starts_at).toLocaleDateString('en-GH')}
                  </option>
                ))}
              </select>
              {services.length === 0 && (
                <p className="mt-2 text-xs text-amber-700">
                  Create a service before recording collections.
                </p>
              )}
            </div>

            <div>
              <label className="text-sm font-medium">Collection date</label>
              <input
                type="date"
                name="transaction_date"
                required
                defaultValue={new Date().toLocaleDateString('en-CA')}
                className={inputClass}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-sm font-medium">Tithes (GH₵)</label>
                <input
                  type="number"
                  name="tithes"
                  min="0"
                  step="0.01"
                  value={tithes}
                  onChange={(e) => setTithes(e.target.value)}
                  placeholder="0.00"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="text-sm font-medium">Offerings (GH₵)</label>
                <input
                  type="number"
                  name="offerings"
                  min="0"
                  step="0.01"
                  value={offerings}
                  onChange={(e) => setOfferings(e.target.value)}
                  placeholder="0.00"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#f2f7f2] p-4">
              <p className="text-sm text-[#607067]">Total collection</p>
              <p className="mt-1 text-2xl font-bold text-[#1d6545]">
                {new Intl.NumberFormat('en-GH', {
                  style: 'currency',
                  currency: 'GHS',
                }).format(total)}
              </p>
            </div>

            <div>
              <label className="text-sm font-medium">Payment method</label>
              <select
                name="payment_method"
                required
                defaultValue="cash"
                className={inputClass}
              >
                <option value="cash">Cash</option>
                <option value="mobile_money">Mobile Money</option>
              </select>
            </div>

            <div>
              <label className="text-sm font-medium">
                Notes (optional)
              </label>
              <textarea
                name="notes"
                rows={2}
                placeholder="Additional collection notes"
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={busy || services.length === 0 || total <= 0}
              className={buttonClass}
            >
              {busy ? 'Recording...' : 'Record and Post Collection'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
