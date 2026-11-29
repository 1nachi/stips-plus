import { useState } from 'react';
import { useSyncExternalStore } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { penPalPosts, postPenPal } from '../api/repository';
import { session } from '../api/session';
import { useSettings } from '../state/settings';
import { AuthorLine, EmptyState, ErrorState, LoadingState, Page } from '../components/ui';

export function PenPalsPage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [text, setText] = useState('');
  const posts = useQuery({ queryKey: ['penpals'], queryFn: () => penPalPosts() });
  const post = useMutation({
    mutationFn: () => postPenPal(text),
    onSuccess: () => {
      setText('');
      void client.invalidateQueries({ queryKey: ['penpals'] });
    },
  });

  return (
    <Page title={t('penPals')} actions={
      <button type="button" className="icon-button" aria-label={t('refresh')} onClick={() => void posts.refetch()}>⟳</button>
    }>
      <div className="notice">{t('penPalHint')}</div>
      {state.signedIn ? (
        <form className="form" onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) post.mutate();
        }}>
          <textarea aria-label={t('writePenPal')} placeholder={t('writePenPal')} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="primary-button" disabled={!text.trim() || post.isPending}>{t('send')}</button>
          {post.isError && <ErrorState error={post.error} />}
        </form>
      ) : (
        <button type="button" className="primary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signIn')}</button>
      )}
      {posts.isPending && <LoadingState />}
      {posts.isError && <ErrorState error={posts.error} onRetry={() => void posts.refetch()} />}
      {!posts.isPending && !posts.isError && (posts.data ?? []).length === 0 && (
        <EmptyState title={t('penPals')} hint={t('penPalHint')} />
      )}
      {(posts.data ?? []).map((item) => (
        <article key={item.id} className="card">
          <div className="meta"><AuthorLine author={item.author} time={item.time} /></div>
          <p>{item.text}</p>
          {item.author.userId && (
            <button type="button" className="chip" onClick={() => navigate(`/conversation/${item.author.userId}?name=${encodeURIComponent(item.author.nickname)}`)}>
              💬 {t('chats')}
            </button>
          )}
        </article>
      ))}
    </Page>
  );
}
