import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { conversations, searchUsers, sendMessage, thread } from '../api/repository';
import { session } from '../api/session';
import { useSyncExternalStore } from 'react';
import { useSettings } from '../state/settings';
import { Avatar, EmptyState, ErrorState, LoadingState, Page } from '../components/ui';
import { formatAgo } from '../domain/time';

export function ChatsPage() {
  const { t, settings } = useSettings();
  const navigate = useNavigate();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [query, setQuery] = useState('');
  const people = useQuery({
    queryKey: ['people', query],
    queryFn: () => searchUsers(query),
    enabled: query.trim().length > 1,
  });
  const chats = useQuery({ queryKey: ['conversations'], queryFn: () => conversations(), enabled: state.signedIn });

  return (
    <Page title={t('chats')} actions={
      <button type="button" className="icon-button" aria-label={t('refresh')} onClick={() => void chats.refetch()}>⟳</button>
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
      {!state.signedIn && <button type="button" className="primary-button" onClick={() => navigate('/signin')}>{t('signIn')}</button>}
      {state.signedIn && chats.isPending && <LoadingState />}
      {state.signedIn && chats.isError && <ErrorState onRetry={() => void chats.refetch()} />}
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
  const messages = useQuery({
    queryKey: ['thread', otherId], queryFn: () => thread(otherId),
    enabled: Number.isFinite(otherId) && state.signedIn, refetchInterval: 3_000,
  });
  const send = useMutation({
    mutationFn: () => sendMessage(otherId, text),
    onSuccess: () => { setText(''); void client.invalidateQueries({ queryKey: ['thread', otherId] }); },
  });

  const list = messages.data ?? [];
  const grouped: { day: string; items: typeof list }[] = [];
  for (const message of list) {
    const day = message.time ? new Date(message.time).toLocaleDateString(settings.lang === 'he' ? 'he-IL' : 'en-US') : '';
    const last = grouped[grouped.length - 1];
    if (last?.day === day) last.items.push(message);
    else grouped.push({ day, items: [message] });
  }

  return (
    <Page title={name || t('chats')} back actions={
      <button type="button" className="icon-button" aria-label={t('profile')} onClick={() => navigate(`/user/${otherId}`)}>◉</button>
    }>
      {!state.signedIn && <button type="button" className="primary-button" onClick={() => navigate('/signin')}>{t('signIn')}</button>}
      {messages.isPending && <LoadingState />}
      {messages.isError && <ErrorState onRetry={() => void messages.refetch()} />}
      {messages.data?.length === 0 && <EmptyState title={t('noChats')} hint={t('noChatsHint')} />}
      <div className="chat-log">
        {grouped.map((group) => (
          <div key={group.day}>
            <div className="day-sep">{group.day}</div>
            {group.items.map((message) => (
              <div key={message.id} className={`bubble ${message.fromUserId === state.userId ? 'mine' : ''}`}>
                {message.text}
                <span className="time">{formatAgo(message.time, Date.now(), settings.lang, settings.countSeconds)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      {state.signedIn && (
        <form className="composer" onSubmit={(event) => { event.preventDefault(); if (text.trim()) send.mutate(); }}>
          <textarea aria-label={t('typeMessage')} placeholder={t('typeMessage')} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="primary-button" disabled={!text.trim() || send.isPending}>{t('send')}</button>
        </form>
      )}
    </Page>
  );
}

