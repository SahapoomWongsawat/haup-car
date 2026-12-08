'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Mail, MessageCircle, Send, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import {
  claimAdminChatRoomAction, closeAdminChatRoomAction, loadAdminChatRoomAction,
  loadAdminChatWidgetAction, sendAdminChatWidgetMessageAction,
  type AdminChatMessage, type AdminChatRoom,
} from '@/actions/admin-chat-widget.actions';

export function AdminChatWidget({ locale, currentUserId }: { locale: string; currentUserId: string }) {
  const t = useTranslations('adminChat');
  const te = useTranslations('errors');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rooms, setRooms] = useState<AdminChatRoom[]>([]);
  const [selected, setSelected] = useState<AdminChatRoom | null>(null);
  const [messages, setMessages] = useState<AdminChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileThread, setMobileThread] = useState(false);

  const showError = useCallback((code: string) => code === '42702' ? t('queueFixRequired') : t('loadError', { code }), [t]);
  const refreshRooms = useCallback(async () => {
    const result = await loadAdminChatWidgetAction();
    if (result.ok) { setRooms(result.data); setError(null); }
    else setError(showError(result.code));
  }, [showError]);
  const refreshThread = useCallback(async (id: string) => {
    const result = await loadAdminChatRoomAction(id);
    if (result.ok) { setSelected(result.data.room); setMessages(result.data.messages); setError(null); }
    else setError(showError(result.code));
  }, [showError]);
  const openWidget = async () => {
    setOpen(true); setLoading(true); setError(null);
    try { await refreshRooms(); } catch { setError(t('loadError', { code: 'UNKNOWN' })); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    if (!open) return;
    const supabase = createClient();
    const channel = supabase.channel('admin-chat-widget-queue')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_conversations' }, () => { void refreshRooms(); if (selected) void refreshThread(selected.id); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, () => { void refreshRooms(); if (selected) void refreshThread(selected.id); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [open, refreshRooms, refreshThread, selected]);
  const selectedId = selected?.id;
  const counts = useMemo(() => ({ open: rooms.filter((room) => room.status === 'open').length, unassigned: rooms.filter((room) => room.status === 'open' && !room.assigned_staff_id).length }), [rooms]);
  const time = (value: string) => new Intl.DateTimeFormat(locale === 'th' ? 'th-TH' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }).format(new Date(value));
  const date = (value: string) => new Intl.DateTimeFormat(locale === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }).format(new Date(value));
  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    if (!selectedId) return;
    setBusy(true); setError(null);
    try { const result = await fn(); if (!result.ok) { setError(te((result.error ?? 'UNKNOWN') as never)); return; } await refreshRooms(); await refreshThread(selectedId); }
    catch { setError(t('loadError', { code: 'UNKNOWN' })); }
    finally { setBusy(false); }
  };
  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selectedId || !draft.trim() || busy) return;
    const text = draft; setBusy(true); setError(null);
    try { const result = await sendAdminChatWidgetMessageAction(selectedId, text); if (!result.ok) { setError(te(result.error)); return; } setDraft(''); await refreshThread(selectedId); await refreshRooms(); }
    catch { setError(t('loadError', { code: 'UNKNOWN' })); }
    finally { setBusy(false); }
  };

  return <div className="print:hidden">
    {open ? <section role="dialog" aria-modal="false" aria-label={t('title')} className="fixed inset-x-2 bottom-20 z-50 flex h-[min(650px,calc(100dvh-6rem))] overflow-hidden rounded-2xl border border-brand-primary/15 bg-white shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-5 sm:w-[min(760px,calc(100vw-2.5rem))]">
      <aside className={`${mobileThread ? 'hidden sm:flex' : 'flex'} w-full shrink-0 flex-col border-r border-brand-primary/10 bg-slate-50 sm:w-[38%]`}>
        <header className="flex items-center justify-between gap-2 bg-linear-to-r from-brand-primary to-brand-navy px-4 py-3.5 text-white"><div><h2 className="font-bold">{t('title')}</h2><p className="text-xs text-white/75">{t('widgetRoomCounts', { open: counts.open, unassigned: counts.unassigned })}</p></div><button type="button" onClick={() => setOpen(false)} aria-label={t('widgetClose')} className="grid size-9 place-items-center rounded-full hover:bg-white/15"><X className="size-5" aria-hidden/></button></header>
        <div className="flex-1 overflow-y-auto" aria-live="polite">
          {loading ? <p className="p-5 text-center text-sm text-ink/60">{t('widgetLoading')}</p> : null}
          {!loading && !rooms.length && !error ? <p className="p-5 text-center text-sm text-ink/60">{t('empty')}</p> : null}
          {rooms.map((room) => <button key={room.id} type="button" onClick={() => { setSelected(room); setMobileThread(true); void refreshThread(room.id); }} className={`w-full border-b border-brand-primary/10 px-4 py-3 text-left transition hover:bg-brand-light/50 ${selected?.id === room.id ? 'bg-blue-100' : 'bg-white'}`}>
            <span className="flex items-start justify-between gap-2"><span className="truncate font-bold text-ink">{room.customer_name}</span><time className="shrink-0 text-[11px] text-ink/50">{time(room.last_message_at)}</time></span>
            <span className="mt-1 block truncate text-xs text-ink/65">{room.last_message ?? t('emptyMessages')}</span>
            <span className="mt-2 flex items-center justify-between gap-2"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${room.status === 'open' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700'}`}>{room.status === 'open' ? t('open') : t('closed')}</span><span className="truncate text-[10px] text-ink/50">{room.assigned_staff_name ?? t('unassigned')}</span></span>
          </button>)}
        </div>
      </aside>
      <div className={`${mobileThread ? 'flex' : 'hidden sm:flex'} min-w-0 flex-1 flex-col`}>
        {selected ? <><header className="flex items-center gap-2 border-b border-brand-primary/10 px-3 py-3 sm:px-4"><button type="button" onClick={() => setMobileThread(false)} aria-label={t('widgetBack')} className="grid size-9 shrink-0 place-items-center rounded-full text-brand-primary hover:bg-brand-light sm:hidden"><ArrowLeft className="size-5" aria-hidden/></button><div className="min-w-0 flex-1"><h3 className="truncate font-bold text-brand-primary">{selected.customer_name}</h3><p className="truncate text-xs text-ink/55">{selected.assigned_staff_name ?? t('unassigned')} · {date(selected.last_message_at)}</p></div>
          {selected.status === 'open' && !selected.assigned_staff_id ? <button type="button" disabled={busy} onClick={() => void act(() => claimAdminChatRoomAction(selected.id))} className="rounded-lg bg-brand-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{t('claim')}</button> : null}
          {selected.status === 'open' && selected.assigned_staff_id === currentUserId ? <button type="button" disabled={busy} onClick={() => { if (window.confirm(t('widgetCloseConfirm'))) void act(() => closeAdminChatRoomAction(selected.id)); }} className="rounded-lg border border-brand-primary/15 px-3 py-2 text-xs font-semibold text-brand-primary disabled:opacity-50">{t('close')}</button> : null}
          <button type="button" onClick={() => setOpen(false)} aria-label={t('widgetClose')} className="hidden size-9 shrink-0 place-items-center rounded-full text-ink/60 hover:bg-slate-100 sm:grid"><X className="size-5" aria-hidden/></button></header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-3 sm:p-4" aria-live="polite">
            {!messages.length ? <p className="py-8 text-center text-sm text-ink/60">{t('emptyMessages')}</p> : messages.map((message) => { const mine = message.sender_user_id === currentUserId; return <article key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 ${mine ? 'rounded-br-sm bg-brand-primary text-white' : 'rounded-bl-sm border border-brand-primary/10 bg-white text-ink shadow-sm'}`}><p className={`mb-1 text-[11px] font-bold ${mine ? 'text-white/75' : 'text-brand-primary'}`}>{message.sender_name} · {date(message.created_at)}</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p></div></article>; })}
          </div>
          {error ? <p role="alert" className="border-t border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">{error}</p> : null}
          {selected.status === 'open' && selected.assigned_staff_id === currentUserId ? <form onSubmit={send} className="flex items-center gap-2 border-t border-brand-primary/10 bg-white p-3"><label htmlFor="admin-chat-widget-draft" className="sr-only">{t('widgetPlaceholder')}</label><input id="admin-chat-widget-draft" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} placeholder={t('widgetPlaceholder')} className="h-11 min-w-0 flex-1 rounded-full border border-brand-primary/15 px-4 text-sm text-ink outline-none focus:border-brand-secondary focus:ring-2 focus:ring-brand-secondary/15"/><button type="submit" disabled={busy || !draft.trim()} aria-label={t('widgetSend')} className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-primary text-white disabled:opacity-40"><Send className="size-5" aria-hidden/></button></form> : null}
          {selected.status === 'open' && selected.assigned_staff_id !== currentUserId ? <p className="border-t border-brand-primary/10 bg-white px-4 py-3 text-center text-xs text-ink/60">{selected.assigned_staff_id ? t('assignedTo', { name: selected.assigned_staff_name ?? t('anotherStaff') }) : t('widgetClaimBeforeReply')}</p> : null}
          {selected.status === 'closed' ? <p className="border-t border-brand-primary/10 bg-white px-4 py-3 text-center text-xs text-ink/60">{t('closed')}</p> : null}
        </> : <div className="hidden flex-1 flex-col items-center justify-center text-center text-ink/50 sm:flex"><MessageCircle className="mb-3 size-10" aria-hidden/><p className="text-sm">{t('widgetSelectRoom')}</p></div>}
      </div>
      {error && !selected ? <div role="alert" className="absolute inset-x-0 bottom-0 border-t border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 sm:inset-x-[38%]">{error}</div> : null}
    </section> : null}
    <button type="button" onClick={() => { if (open) setOpen(false); else void openWidget(); }} aria-label={open ? t('widgetClose') : t('widgetOpen')} aria-expanded={open} className="fixed bottom-5 right-5 z-50 grid size-14 place-items-center rounded-full bg-brand-primary text-white shadow-xl shadow-brand-primary/30 transition hover:-translate-y-0.5 hover:bg-brand-navy focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-secondary">
      {open ? <X className="size-6" aria-hidden/> : <Mail className="size-6" aria-hidden/>}{!open ? <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full border-2 border-white bg-brand-secondary text-[10px] font-bold">{Math.min(counts.unassigned, 9) || ''}</span> : null}
    </button>
  </div>;
}
