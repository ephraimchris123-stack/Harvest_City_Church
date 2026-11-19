'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export async function createChurchService(formData: FormData) {
  const supabase = await createClient();
  const name = String(formData.get('name') ?? '').trim();
  const serviceType = String(formData.get('service_type') ?? '');
  const startsAt = String(formData.get('starts_at') ?? '');
  const branchId = String(formData.get('branch_id') ?? '');
  if (!name || !serviceType || !startsAt || !branchId) return { error: 'Complete all service details.' };
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return { error: 'Enter a valid service date and time.' };

  const { data, error } = await supabase.rpc('hccms_create_finance_service', {
    p_name: name, p_service_type: serviceType, p_starts_at: date.toISOString(), p_branch_id: branchId,
  });
  if (error) return { error: error.message };
  revalidatePath('/finance');
  return { success: true, id: data };
}

export async function recordServiceCollection(formData: FormData) {
  const supabase = await createClient();
  const serviceId = String(formData.get('service_id') ?? '');
  const paymentMethod = String(formData.get('payment_method') ?? '');
  const date = String(formData.get('transaction_date') ?? '');
  const rawTithes = String(formData.get('tithes') ?? '0').trim();
  const rawOfferings = String(formData.get('offerings') ?? '0').trim();
  const tithes = Number(rawTithes);
  const offerings = Number(rawOfferings);
  const notes = String(formData.get('notes') ?? '').trim();

  if (!serviceId || !date || !paymentMethod) return { error: 'Select a service, date and payment method.' };
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) ||
      !/^\\d+(\\.\\d{1,2})?$/.test(rawTithes || '0') ||
      !/^\\d+(\\.\\d{1,2})?$/.test(rawOfferings || '0') ||
      !Number.isFinite(tithes) || !Number.isFinite(offerings) ||
      tithes < 0 || offerings < 0 || tithes > 999999999999 || offerings > 999999999999) {
    return { error: 'Enter a valid date and amounts with no more than two decimal places.' };
  }
  if (tithes + offerings <= 0) return { error: 'Enter a tithes or offerings amount.' };
  if (!['cash', 'mobile_money'].includes(paymentMethod)) return { error: 'Invalid payment method.' };

  const { data, error } = await supabase.rpc('hccms_record_service_collection', {
    p_service_id: serviceId, p_transaction_date: date, p_payment_method: paymentMethod,
    p_tithes: tithes, p_offerings: offerings, p_notes: notes || null,
  });
  if (error) return { error: error.message };
  revalidatePath('/finance');
  return { success: true, id: data };
}

export async function createPaymentReconciliation(formData: FormData) {
  const supabase = await createClient();
  const branchId = String(formData.get('branch_id') ?? '');
  const method = String(formData.get('payment_method') ?? '');
  const start = String(formData.get('period_start') ?? '');
  const end = String(formData.get('period_end') ?? '');
  const raw = String(formData.get('actual_balance') ?? '').trim();
  const actual = Number(raw);
  const notes = String(formData.get('notes') ?? '').trim();

  if (!branchId || !start || !end || !method || !raw) return { error: 'Complete all reconciliation fields.' };
  if (!['cash', 'mobile_money'].includes(method)) return { error: 'Choose Cash or Mobile Money.' };
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(start) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(end) || end < start) {
    return { error: 'Enter a valid reconciliation period.' };
  }
  if (!Number.isFinite(actual) || actual < 0 || !/^\\d+(\\.\\d{1,2})?$/.test(raw)) {
    return { error: 'Enter a non-negative amount with no more than two decimal places.' };
  }

  const { data, error } = await supabase.rpc('hccms_create_payment_reconciliation', {
    p_branch_id: branchId, p_payment_method: method, p_period_start: start,
    p_period_end: end, p_actual_balance: actual, p_notes: notes || null,
  });
  if (error) return { error: error.message };
  revalidatePath('/finance');
  return { success: true, id: data };
}
