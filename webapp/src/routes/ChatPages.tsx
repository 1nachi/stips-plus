import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { conversations, newerMessages, searchUsers, sendMessage, thread } from '../api/repository';
import { session } from '../api/session';
import { ApiError } from '../api/errors';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { nextBeforeIdParam, nextPageParam, uniqueById } from '../domain/paging';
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
  const chats = useInfiniteQuery({
    queryKey: ['conversations'],
    queryFn: ({ pageParam }) => conversations(pageParam),
    enabled: state.signedIn,
    initialPageParam: 1,
    getNextPageParam: (last, all, pageParam) => {
      const ids = (pages: typeof all) => pages.map((page) => page.map((chat) => ({ id: chat.other.userId ?? 0 })));
      return nextPageParam(last.map((chat) => ({ id: chat.other.userId ?? 0 })), ids(all), pageParam, 1);
    },
  });
  const chatItems = uniqueById((chats.data?.pages.flat() ?? []).map((chat) => ({ ...chat, id: chat.other.userId ?? 0 })));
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
      {state.signedIn && !chats.isPending && !chats.isError && chatItems.length === 0 && <EmptyState title={t('noChats')} hint={t('noChatsHint')} />}
      {chatItems.map((chat) => chat.other.userId && (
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
      {chats.hasNextPage && (
        <button type="button" className="secondary-button" onClick={() => void chats.fetchNextPage()}>
          {chats.isFetchingNextPage ? t('loading') : t('loadMore')}
        </button>
      )}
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
  const location = useLocation();
  const name = searchParams.get('name') ?? '';
  const [text, setText] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [afterId, setAfterId] = useState(0);
  const [pending, setPending] = useState<ChatMessage[]>([]);
  const [sent, setSent] = useState<ChatMessage[]>([]);
  const logRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const restoreScrollRef = useRef<number | null>(null);

  const enabled = Number.isFinite(otherId) && state.signedIn;
  const history = useInfiniteQuery({
    queryKey: ['thread-history', otherId],
    queryFn: ({ pageParam }) => thread(otherId, pageParam),
    enabled,
    initialPageParam: null as number | null,
    getNextPageParam: (last, all) => nextBeforeIdParam(last, all, 1),
  });
  const newer = useQuery({
    queryKey: ['thread-new', otherId, afterId],
    queryFn: () => newerMessages(otherId, afterId),
    enabled: enabled && afterId > 0,
    refetchInterval: 3_000,
  });

  const historyItems = uniqueById(history.data?.pages.flat() ?? []);
  useEffect(() => {
    setAfterId(0);
    setPending([]);
    setSent([]);
    nearBottomRef.current = true;
  }, [otherId]);

  useEffect(() => {
    const latest = Math.max(0, ...historyItems.map((message) => message.id), ...(newer.data ?? []).map((message) => message.id));
    setAfterId((current) => Math.max(current, latest));
  }, [historyItems, newer.data]);

  const list = useMemo(() => {
    const confirmed = uniqueById([...historyItems, ...(newer.data ?? [])]).sort((a, b) => a.id - b.id);
    const pendingFresh = pending.filter((message) => !confirmed.some((item) => item.id === message.id));
    const sentFresh = sent.filter((message) => !confirmed.some((item) => item.id === message.id));
    return [...confirmed, ...sentFresh, ...pendingFresh];
  }, [historyItems, newer.data, pending, sent]);

  useEffect(() => {
    if (state.signedIn) void client.invalidateQueries({ queryKey: ['unread'] });
  }, [state.signedIn, otherId, client]);

  const send = useMutation({
    mutationFn: (draft: string) => sendMessage(otherId, draft),
    onMutate: (draft) => {
      setSendError(null);
      const tempId = -Date.now();
      setPending((old) => [...old, {
        id: tempId, text: draft, time: Date.now(), fromUserId: state.userId, toUserId: otherId,
      }]);
      setText('');
      nearBottomRef.current = true;
      return { tempId, draft };
    },
    onError: (error, _draft, ctx) => {
      if (ctx?.tempId) setPending((old) => old.filter((message) => message.id !== ctx.tempId));
      setText(ctx?.draft ?? '');
      setSendError(error instanceof ApiError && error.isAuth() ? t('sessionExpired') : t('sendFailed'));
    },
    onSuccess: (newId, draft, ctx) => {
      if (ctx?.tempId) setPending((old) => old.filter((message) => message.id !== ctx.tempId));
      if (newId) {
        setSent((old) => [...old, {
          id: newId, text: draft, time: Date.now(), fromUserId: state.userId, toUserId: otherId,
        }]);
        setAfterId((current) => Math.max(current, newId));
      }
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['conversations'] });
      void client.invalidateQueries({ queryKey: ['unread'] });
    },
  });

  useEffect(() => {
    const el = logRef.current;
    if (!el || !nearBottomRef.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [list.length, otherId]);

  useEffect(() => {
    const el = logRef.current;
    if (!el || restoreScrollRef.current === null) return;
    el.scrollTop = el.scrollHeight - restoreScrollRef.current;
    restoreScrollRef.current = null;
  }, [historyItems.length]);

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

  function loadEarlier() {
    const el = logRef.current;
    if (el) restoreScrollRef.current = el.scrollHeight - el.scrollTop;
    nearBottomRef.current = false;
    void history.fetchNextPage();
  }

  return (
    <Page title={name || t('chats')} back actions={
      <button type="button" className="icon-button" aria-label={t('profile')} onClick={() => navigate(`/user/${otherId}`)}>◉</button>
    }>
      {!state.signedIn && <button type="button" className="primary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signIn')}</button>}
      {history.isPending && <LoadingState />}
      {history.isError && <ErrorState error={history.error} onRetry={() => void history.refetch()} />}
      {newer.isError && <div className="notice" role="alert">{t('errorTitle')}</div>}
      {state.signedIn && !history.isPending && !history.isError && list.length === 0 && <EmptyState title={t('noChats')} hint={t('noChatsHint')} />}
      {history.hasNextPage && (
        <button type="button" className="secondary-button" onClick={loadEarlier}>
          {history.isFetchingNextPage ? t('loading') : t('loadEarlier')}
        </button>
      )}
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
