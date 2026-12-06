'use client';

import { FormEvent, useState } from 'react';
import { Bot, Send, UserRound, LoaderCircle } from 'lucide-react';

type Message = { role: 'user' | 'assistant'; content: string };
export function AiAssistant() {
  const [messages, setMessages] = useState<Message[]>([{ role: 'assistant', content: 'Hello. I can help interpret the approved operational summaries available in your current HCCMS workspace. I will be clear when the available data cannot answer a question.' }]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); const q = question.trim(); if (!q || busy) return;
    setMessages(current => [...current, { role: 'user', content: q }]); setQuestion(''); setBusy(true); setError('');
    try {
      const response = await fetch('/api/ai/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The request failed.');
      setMessages(current => [...current, { role: 'assistant', content: data.answer }]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to contact the assistant.'); }
    finally { setBusy(false); }
  }
  return <div className="flex min-h-[520px] flex-col"><div className="flex-1 space-y-4 p-5 md:p-6">{messages.map((message,index)=><div key={index} className={`flex gap-3 ${message.role==='user'?'flex-row-reverse':''}`}><div className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${message.role==='assistant'?'bg-emerald-50 text-emerald-800':'bg-slate-100 text-slate-600'}`}>{message.role==='assistant'?<Bot size={16}/>:<UserRound size={16}/>}</div><div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${message.role==='assistant'?'bg-slate-50 text-slate-700':'bg-emerald-800 text-white'}`}>{message.content}</div></div>)}{busy&&<div className="flex items-center gap-3 text-xs text-slate-400"><LoaderCircle size={16} className="animate-spin"/>Reviewing authorised summaries…</div>}{error&&<div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">{error}</div>}</div><form onSubmit={submit} className="border-t border-slate-100 bg-slate-50/80 p-4 md:p-5"><label htmlFor="ai-question" className="sr-only">Ask the HCCMS assistant</label><div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm focus-within:border-emerald-400"><textarea id="ai-question" rows={2} maxLength={2000} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about your authorised church operations…" className="max-h-32 min-h-[48px] flex-1 resize-y border-0 bg-transparent px-2 py-2 text-sm outline-none placeholder:text-slate-400"/><button disabled={!question.trim()||busy} aria-label="Send question" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-800 text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-40">{busy?<LoaderCircle size={17} className="animate-spin"/>:<Send size={17}/>}</button></div><p className="mt-2 px-1 text-[10px] text-slate-400">Do not enter confidential pastoral details, personal health information or sensitive member information.</p></form></div>;
}
