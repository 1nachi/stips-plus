import { useEffect, useSyncExternalStore } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { notifications, unreadCounts } from '../api/repository';
import { session } from '../api/session';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { EmptyState, ErrorState, LoadingState, Page } from '../components/ui';
import { formatAgo } from '../domain/time';

export function NotificationsPage() {
  const { t, settings } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const query = useQuery({ queryKey: ['notifications'], queryFn: () => notifications(), enabled: state.signedIn });
  const counts = useQuery({ queryKey: ['unread'], queryFn: unreadCounts, enabled: state.signedIn });
  const pull = usePullToRefresh(async () => { await Promise.all([query.refetch(), client.invalidateQueries({ queryKey: ['unread'] })]); });

  useEffect(() => {
    if (!state.signedIn) return;
    void query.refetch();
    void client.invalidateQueries({ queryKey: ['unread'] });
  }, [state.signedIn]);

  return (
    <Page title={t('notifications')} back pull={pull} actions={
      <button type="button" className="icon-button" aria-label={t('refresh')} onClick={() => { void query.refetch(); void client.invalidateQueries({ queryKey: ['unread'] }); }}>⟳</button>
    }>
      {!state.signedIn && <button type="button" className="primary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signIn')}</button>}
      {state.signedIn && counts.data && counts.data.notifications > 0 && (
        <div className="notice">{counts.data.notifications} {t('notifications')}</div>
      )}
      {state.signedIn && query.isPending && <LoadingState />}
      {state.signedIn && query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {state.signedIn && query.data?.length === 0 && <EmptyState title={t('noNotifications')} hint={t('noNotificationsHint')} />}
      {state.signedIn && query.data && query.data.some((n) => !n.viewed) && <div className="meta"><strong>{t('new')}</strong></div>}
      {query.data?.map((n, index) => {
        const to = n.target?.kind === 'question'
          ? `/question/${n.target.id}${n.target.answerId ? `#answer-${n.target.answerId}` : ''}`
          : n.target?.kind === 'profile' ? `/user/${n.target.id}` : null;
        const prev = query.data?.[index - 1];
        const showViewed = n.viewed && (!prev || !prev.viewed);
        const content = (
          <>
            <span className="body">
              <strong className={n.viewed ? '' : 'unread'}>{n.text}</strong>
              {n.note && <span>{n.note}</span>}
            </span>
            <span className="meta">{formatAgo(n.time, Date.now(), settings.lang, settings.countSeconds)}</span>
          </>
        );
        return (
          <div key={n.id}>
            {showViewed && <div className="meta"><strong>{t('earlier')}</strong></div>}
            {to ? <Link className="list-row" to={to}>{content}</Link> : <div className="list-row">{content}</div>}
          </div>
        );
      })}
    </Page>
  );
}
