import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: Request) {
  const cronSecret = process.env.COMMUNICATIONS_CRON_SECRET;
  const auth = request.headers.get('authorization');
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: 'Service configuration missing' }, { status: 500 });
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: due, error } = await supabase.from('hccms_communication_queue').select('*').eq('status', 'pending').lte('scheduled_at', new Date().toISOString()).order('scheduled_at').limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  let sent = 0, failed = 0;
  for (const item of due ?? []) {
    await supabase.from('hccms_communication_queue').update({ status: 'processing', attempts: (item.attempts ?? 0) + 1, updated_at: new Date().toISOString() }).eq('id', item.id).eq('status', 'pending');
    try {
      let response: Response;
      if (item.channel === 'sms') {
        const endpoint = process.env.SMS_GATEWAY_URL;
        const apiKey = process.env.SMS_GATEWAY_API_KEY;
        if (!endpoint || !apiKey) throw new Error('SMS gateway is not configured');
        response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ to: item.recipient_phone, message: item.message, sender: process.env.SMS_SENDER_ID }) });
      } else if (item.channel === 'whatsapp') {
        const token = process.env.WHATSAPP_ACCESS_TOKEN, phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
        if (!token || !phoneId) throw new Error('WhatsApp Cloud API is not configured');
        response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: item.recipient_phone, type: 'text', text: { body: item.message } }) });
      } else {
        throw new Error('Email delivery provider is not configured in this processor');
      }
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.message || body?.error?.message || `Provider returned HTTP ${response.status}`);
      await supabase.from('hccms_communication_queue').update({ status: 'sent', provider: item.channel === 'whatsapp' ? 'meta_whatsapp' : 'sms_gateway', provider_message_id: body?.messages?.[0]?.id || body?.message_id || null, sent_at: new Date().toISOString(), error_message: null, updated_at: new Date().toISOString() }).eq('id', item.id);
      sent++;
    } catch (e) {
      await supabase.from('hccms_communication_queue').update({ status: 'failed', error_message: e instanceof Error ? e.message : 'Delivery failed', updated_at: new Date().toISOString() }).eq('id', item.id);
      failed++;
    }
  }
  return NextResponse.json({ processed: due?.length ?? 0, sent, failed });
}
