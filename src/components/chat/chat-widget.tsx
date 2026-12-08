'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Mail, MessageCircle, Send, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { loadChatWidgetAction, sendChatWidgetMessageAction, type ChatWidgetSnapshot } from '@/actions/chat-widget.actions';
import { createClient } from '@/lib/supabase/client';

export function ChatWidget({ locale, visible, signedIn }: { locale: string; visible: boolean; signedIn: boolean }) {
  const t = useTranslations('chatWidget');
  const te = useTranslations('errors');
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [snapshot, setSnapshot] = useState<ChatWidgetSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const isChatPage = pathname === `/${locale}/chat`;

  const refresh = useCallback(async (conversationId?: string) => {
    const result = await loadChatWidgetAction(conversationId);
    if (result.ok) { setSnapshot(result.data); setError(null); }
    else setError(result.setupRequired ? t('migrationRequired') : te(result.error));
  }, [t, te]);

  useEffect(() => {
    if (!open || !snapshot?.conversationId || !signedIn) return;
    const supabase = createClient();
    const channel = supabase.channel(`chat-widget:${snapshot.conversationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `conversation_id=eq.${snapshot.conversationId}` }, () => { void refresh(snapshot.conversationId); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_conversations', filter: `id=eq.${snapshot.conversationId}` }, () => { void refresh(snapshot.conversationId); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [open, refresh, signedIn, snapshot?.conversationId]);

  useEffect(() => {
    if (!open || !snapshot?.messages.length) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [open, snapshot?.messages.length]);

  if (!visible || isChatPage) return null;
  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!snapshot || snapshot.status !== 'open' || !draft.trim() || sending) return;
    const body = draft;
    setSending(true); setError(null);
    try {
      const result = await sendChatWidgetMessageAction(snapshot.conversationId, body);
      if (result.ok) { setDraft(''); await refresh(snapshot.conversationId); }
      else setError(te(result.error));
    } catch { setError(t('loadError')); }
    finally { setSending(false); }
  };
  const openChat = async () => {
    setOpen(true);
    if (!signedIn) return;
    setLoading(true); setError(null);
    try {
      const result = await loadChatWidgetAction();
      if (result.ok) setSnapshot(result.data);
      else setError(result.setupRequired ? t('migrationRequired') : te(result.error));
    } catch { setError(t('loadError')); }
    finally { setLoading(false); }
  };
  const time = (value: string) => new Intl.DateTimeFormat(locale === 'th' ? 'th-TH' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }).format(new Date(value));

  return <div className="print:hidden">
    {open ? <section role="dialog" aria-modal="false" aria-labelledby="chat-widget-title" className="fixed inset-x-3 bottom-20 z-50 flex h-[min(620px,calc(100dvh-6rem))] flex-col overflow-hidden rounded-2xl border border-brand-primary/15 bg-white shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-5 sm:w-[min(390px,calc(100vw-2.5rem))]">
      <header className="flex items-center justify-between gap-3 bg-linear-to-r from-brand-primary to-brand-navy px-4 py-3.5 text-white">
        <div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15"><Mail className="size-5" aria-hidden/></span><div className="min-w-0"><h2 id="chat-widget-title" className="truncate font-bold">{t('title')}</h2><p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/75"><span className="size-2 rounded-full bg-emerald-300"/>{t('subtitle')}</p></div></div>
        <button type="button" onClick={() => setOpen(false)} aria-label={t('close')} className="grid size-9 shrink-0 place-items-center rounded-full text-white/80 hover:bg-white/15 hover:text-white"><X className="size-5" aria-hidden/></button>
      </header>
      {!signedIn ? <div className="flex flex-1 flex-col items-center justify-center px-7 text-center"><MessageCircle className="mb-3 size-10 text-brand-secondary" aria-hidden/><p className="text-sm leading-relaxed text-ink/70">{t('signInHelp')}</p><Link href={{ pathname: '/login', query: { next: `/${locale}/chat` } }} className="mt-4 rounded-xl bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-navy">{t('signIn')}</Link></div> : <>
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4" aria-live="polite">
          {loading ? <p className="py-8 text-center text-sm text-ink/55">{t('loading')}</p> : null}
          {!loading && snapshot?.messages.length === 0 ? <div className="mx-auto mt-10 max-w-60 text-center"><Mail className="mx-auto mb-2 size-8 text-brand-secondary/70" aria-hidden/><p className="text-sm leading-relaxed text-ink/65">{t('empty')}</p></div> : null}
          {snapshot?.messages.map((message) => {
            const mine = message.sender_user_id === snapshot.customerUserId;
            return <article key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${mine ? 'rounded-br-sm bg-brand-primary text-white' : 'rounded-bl-sm border border-brand-primary/10 bg-white text-ink shadow-sm'}`}>
                {!mine ? <p className="mb-1 text-[11px] font-bold text-brand-primary">{message.sender_name}</p> : null}
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>
                <time className={`mt-1 block text-right text-[10px] ${mine ? 'text-white/65' : 'text-ink/45'}`}>{time(message.created_at)}</time>
              </div>
            </article>;
          })}
        </div>
        {error ? <p role="alert" className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-800">{error}</p> : null}
        {snapshot?.status === 'open' ? <form onSubmit={send} className="flex items-center gap-2 border-t border-brand-primary/10 bg-white p-3">
          <label htmlFor="chat-widget-draft" className="sr-only">{t('placeholder')}</label>
          <input id="chat-widget-draft" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} placeholder={t('placeholder')} className="h-11 min-w-0 flex-1 rounded-full border border-brand-primary/15 bg-white px-4 text-sm text-ink outline-none focus:border-brand-secondary focus:ring-2 focus:ring-brand-secondary/15"/>
          <button type="submit" disabled={sending || !draft.trim()} aria-label={t('send')} className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-primary text-white transition hover:bg-brand-navy disabled:cursor-not-allowed disabled:opacity-40"><Send className="size-5" aria-hidden/></button>
        </form> : null}
        {snapshot?.status === 'closed' ? <div className="border-t border-brand-primary/10 bg-white p-3"><button type="button" onClick={() => void openChat()} className="w-full rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-navy">{t('newChat')}</button></div> : null}
      </>}
    </section> : null}
    <button type="button" onClick={() => { if (open) setOpen(false); else void openChat(); }} aria-label={open ? t('close') : t('open')} aria-expanded={open} className="fixed bottom-5 right-5 z-50 grid size-14 place-items-center rounded-full bg-brand-primary text-white shadow-xl shadow-brand-primary/30 transition hover:-translate-y-0.5 hover:bg-brand-navy focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-secondary">
      {open ? <X className="size-6" aria-hidden/> : <Mail className="size-6" aria-hidden/>}
      {!open ? <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-brand-secondary" aria-hidden/> : null}
    </button>
  </div>;
}
