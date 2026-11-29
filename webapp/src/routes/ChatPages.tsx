import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { conversations, newerMessages, searchUsers, sendMessage, thread } from '../api/repository';
import { session } from '../api/session';
import { ApiError } from '../api/errors';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { Avatar, EmptyState, ErrorState, LoadingState, Page } from '../components/ui';
import { linkifyText, sanitizeHref } from '../domain/text';
import { formatAgo } from '../domain/time';
import type { ChatMessage } from '../domain/models';

export function ChatsPage() {
  const { t, settings } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [query, setQuery] = useState('');
  const people = useQuery({
    queryKey: ['people', query],
    queryFn: () => searchUsers(query),
    enabled: query.trim().length > 1,
  });
  const chats = useQuery({ queryKey: ['conversations'], queryFn: () => conversations(), enabled: state.signedIn });
  const pull = usePullToRefresh(async () => { await Promise.all([chats.refetch(), client.invalidateQueries({ queryKey: ['unread'] })]); });

  useEffect(() => {
    if (state.signedIn) void client.invalidateQueries({ queryKey: ['unread'] });
  }, [state.signedIn, client]);

  return (
    <Page title={t('chats')} pull={pull} actions={
      <button type="button" className="icon-button" aria-label={t('refresh')} onClick={() => { void chats.refetch(); void client.invalidateQueries({ queryKey: ['unread'] }); }}>⟳</button>
    }>
      <form onSubmit={(event) => event.preventDefault()}>
        <input className="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchPeople')} aria-label={t('searchPeople')} />
      </form>
      {people.data?.map((person) => person.userId && (
        <button key={person.userId} type="button" className="list-row"
          onClick={() => navigate(`/conversation/${person.userId}?name=${encodeURIComponent(person.nickname)}`)}>
          <Avatar author={person} />
          <span className="body"><strong>{person.nickname}</strong><span>{t('chats')}</span></span>
          <span>→</span>
        </button>
      ))}
      {!state.signedIn && <button type="button" className="primary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signIn')}</button>}
      {state.signedIn && chats.isPending && <LoadingState />}
      {state.signedIn && chats.isError && <ErrorState error={chats.error} onRetry={() => void chats.refetch()} />}
      {state.signedIn && chats.data?.length === 0 && <EmptyState title={t('noChats')} hint={t('noChatsHint')} />}
      {chats.data?.map((chat) => chat.other.userId && (
        <Link key={chat.other.userId} className="list-row"
          to={`/conversation/${chat.other.userId}?name=${encodeURIComponent(chat.other.nickname)}`}>
          <Avatar author={chat.other} />
          <span className="body">
            <strong className={chat.unread ? 'unread' : ''}>{chat.other.nickname}</strong>
            <span>{chat.lastFromMe ? `${t('you')}: ` : ''}{chat.lastMessage}</span>
          </span>
          <span className="meta">{formatAgo(chat.time, Date.now(), settings.lang, settings.countSeconds)}</span>
          {chat.unread > 0 && <span className="badge-dot">{chat.unread}</span>}
        </Link>
      ))}
    </Page>
  );
}

export function ConversationPage() {
  const { userId } = useParams();
  const otherId = Number(userId);
  const { t, settings } = useSettings();
  const client = useQueryClient();
  const navigate = useNavigate();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [searchParams] = useSearchParams();
  const name = searchParams.get('name') ?? '';
  const [text, setText] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const messages = useQuery({
    queryKey: ['thread', otherId],
    queryFn: async () => {
      const existing = client.getQueryData<ChatMessage[]>(['thread', otherId]) ?? [];
      if (existing.length > 0) {
        const afterId = existing[existing.length - 1]?.id ?? 0;
        const incoming = await newerMessages(otherId, afterId);
        if (incoming.length === 0) return existing;
        const seen = new Set(existing.map((m) => m.id));
        return [...existing, ...incoming.filter((m) => !seen.has(m.id))].sort((a, b) => a.id - b.id);
      }
      return thread(otherId);
    },
    enabled: Number.isFinite(otherId) && state.signedIn,
    refetchInterval: 3_000,
  });

  useEffect(() => {
    if (state.signedIn) void client.invalidateQueries({ queryKey: ['unread'] });
  }, [state.signedIn, otherId, client]);

  const send = useMutation({
    mutationFn: (draft: string) => sendMessage(otherId, draft),
    onMutate: async (draft) => {
      setSendError(null);
      await client.cancelQueries({ queryKey: ['thread', otherId] });
      const previous = client.getQueryData<ChatMessage[]>(['thread', otherId]);
      const tempId = -Date.now();
      const temp: ChatMessage = { id: tempId, text: draft, time: Date.now(), fromUserId: state.userId, toUserId: otherId };
      client.setQueryData<ChatMessage[]>(['thread', otherId], (old = []) => [...old, temp]);
      setText('');
      return { previous, tempId };
    },
    onError: (error, draft, ctx) => {
      if (ctx?.previous) client.setQueryData(['thread', otherId], ctx.previous);
      setText(draft);
      setSendError(error instanceof ApiError && error.isAuth() ? t('sessionExpired') : t('sendFailed'));
    },
    onSuccess: (newId, _draft, ctx) => {
      if (newId && ctx?.tempId) {
        client.setQueryData<ChatMessage[]>(['thread', otherId], (old = []) => old.map((m) => m.id === ctx.tempId ? { ...m, id: newId } : m));
      }
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['conversations'] });
      void client.invalidateQueries({ queryKey: ['unread'] });
    },
  });

  const list = messages.data ?? [];
  useEffect(() => {
    const el = logRef.current;
    if (!el || !nearBottomRef.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [list.length, otherId]);

  const grouped = useMemo(() => {
    const result: { day: string; items: ChatMessage[] }[] = [];
    for (const message of list) {
      const day = message.time ? new Date(message.time).toLocaleDateString(settings.lang === 'he' ? 'he-IL' : 'en-US') : '';
      const last = result[result.length - 1];
      if (last?.day === day) last.items.push(message);
      else result.push({ day, items: [message] });
    }
    return result;
  }, [list, settings.lang]);

  return (
    <Page title={name || t('chats')} back actions={
      <button type="button" className="icon-button" aria-label={t('profile')} onClick={() => navigate(`/user/${otherId}`)}>◉</button>
    }>
      {!state.signedIn && <button type="button" className="primary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signIn')}</button>}
      {messages.isPending && <LoadingState />}
      {messages.isError && <ErrorState error={messages.error} onRetry={() => void messages.refetch()} />}
      {state.signedIn && !messages.isPending && !messages.isError && list.length === 0 && <EmptyState title={t('noChats')} hint={t('noChatsHint')} />}
      <div className="chat-log" ref={logRef} aria-live="polite" onScroll={() => {
        const el = logRef.current; if (!el) return;
        nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}>
        {grouped.map((group) => (
          <div key={group.day}>
            <div className="day-sep">{group.day}</div>
            {group.items.map((message) => (
              <div key={message.id} className={`bubble ${message.fromUserId === state.userId ? 'mine' : ''}`}>
                <div className="rich-text">{linkifyText(message.text).map((part, i) => {
                  if (part.type !== 'link') return <span key={i}>{part.value}</span>;
                  const href = sanitizeHref(part.value);
                  return href ? <a key={i} href={href} target="_blank" rel="noreferrer noopener">{part.value}</a> : <span key={i}>{part.value}</span>;
                })}</div>
                <div className="meta">
                  <span className="time">{formatAgo(message.time, Date.now(), settings.lang, settings.countSeconds)}</span>
                  <button type="button" className="chip" onClick={() => { void navigator.clipboard?.writeText(message.text); setCopiedId(message.id); window.setTimeout(() => setCopiedId((id) => id === message.id ? null : id), 1200); }}>{copiedId === message.id ? t('copied') : t('copy')}</button>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      {state.signedIn && (
        <form className="composer" onSubmit={(event) => { event.preventDefault(); const draft = text.trim(); if (draft && !send.isPending) send.mutate(draft); }}>
          <textarea aria-label={t('typeMessage')} placeholder={t('typeMessage')} value={text}
            onChange={(e) => { setText(e.target.value); if (sendError) setSendError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const draft = text.trim(); if (draft && !send.isPending) send.mutate(draft); } }} />
          <button type="submit" className="primary-button" disabled={!text.trim() || send.isPending}>{t('send')}</button>
          {sendError && <div className="notice" role="alert">{sendError} {text.trim() && <button type="button" className="chip" onClick={() => { const draft = text.trim(); if (draft && !send.isPending) send.mutate(draft); }}>{t('retry')}</button>}</div>}
        </form>
      )}
    </Page>
  );
}

