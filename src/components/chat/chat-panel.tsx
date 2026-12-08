'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Send } from 'lucide-react';
import { claimChatAction, closeChatAction, sendAdminChatMessageAction, sendCustomerChatMessageAction } from '@/actions/chat.actions';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';

export type ChatMessage = { id: string; sender_user_id: string; sender_role: string; sender_name: string; body: string; created_at: string };
type Props = {
  conversationId: string;
  messages: ChatMessage[];
  locale: string;
  currentUserId: string;
  mode: 'customer' | 'staff';
  status: 'open' | 'closed';
  assignedStaffId: string | null;
  labels: { customer: string; staff: string; assigned: string; claim: string; closed: string; placeholder: string; send: string; close: string; closeConfirm: string; empty: string };
};

export function ChatPanel({ conversationId, messages, locale, currentUserId, mode, status, assignedStaffId, labels }: Props) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`chat:${conversationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `conversation_id=eq.${conversationId}` }, () => router.refresh())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_conversations', filter: `id=eq.${conversationId}` }, () => router.refresh())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [conversationId, router]);

  const canReply = status === 'open' && (mode === 'customer' || assignedStaffId === currentUserId);
  const time = (value: string) => new Intl.DateTimeFormat(locale === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(value));
  return <section className="overflow-hidden rounded-card border border-brand-primary/10 bg-surface shadow-soft">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-primary/10 bg-brand-light/50 px-4 py-3 sm:px-5">
      <p className="text-sm font-semibold text-brand-primary">{status === 'closed' ? labels.closed : assignedStaffId ? labels.assigned : labels.staff}</p>
      {mode === 'staff' && status === 'open' && !assignedStaffId ? <form action={claimChatAction}><input type="hidden" name="locale" value={locale}/><input type="hidden" name="conversationId" value={conversationId}/><Button size="sm">{labels.claim}</Button></form> : null}
      {mode === 'staff' && status === 'open' && assignedStaffId === currentUserId ? <form action={closeChatAction}><input type="hidden" name="locale" value={locale}/><input type="hidden" name="conversationId" value={conversationId}/><Button type="submit" size="sm" variant="outline" onClick={(event) => { if (!window.confirm(labels.closeConfirm)) event.preventDefault(); }}>{labels.close}</Button></form> : null}
    </div>
    <div className="max-h-[60vh] min-h-64 space-y-3 overflow-y-auto p-4 sm:p-5" aria-live="polite">
      {!messages.length ? <p className="py-8 text-center text-sm text-ink/60">{labels.empty}</p> : messages.map((message) => {
        const mine = message.sender_user_id === currentUserId;
        return <article key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
          <div className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[75%] ${mine ? 'rounded-br-sm bg-brand-primary text-white' : 'rounded-bl-sm border border-brand-primary/10 bg-white text-ink'}`}>
            <p className={`mb-1 text-xs font-bold ${mine ? 'text-white/80' : 'text-brand-primary'}`}>{message.sender_name} · {message.sender_role === 'customer' ? labels.customer : labels.staff}</p>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>
            <time className={`mt-1 block text-right text-[11px] ${mine ? 'text-white/70' : 'text-ink/50'}`}>{time(message.created_at)}</time>
          </div>
        </article>;
      })}
    </div>
    {canReply ? <form action={mode === 'customer' ? sendCustomerChatMessageAction : sendAdminChatMessageAction} className="border-t border-brand-primary/10 bg-white p-3 sm:p-4">
      <input type="hidden" name="locale" value={locale}/><input type="hidden" name="conversationId" value={conversationId}/>
      <label className="sr-only" htmlFor={`chat-message-${conversationId}`}>{labels.placeholder}</label>
      <div className="flex items-end gap-2"><textarea id={`chat-message-${conversationId}`} name="body" required maxLength={4000} rows={2} placeholder={labels.placeholder} className="max-h-40 min-h-12 flex-1 resize-y rounded-xl border border-brand-primary/15 bg-white px-3 py-3 text-sm text-ink focus:border-brand-secondary focus:outline-none focus:ring-2 focus:ring-brand-secondary/20"/>
        <Button type="submit" aria-label={labels.send}><Send className="size-4" aria-hidden/><span className="hidden sm:inline">{labels.send}</span></Button></div>
    </form> : null}
  </section>;
}
