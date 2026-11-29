import { useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { notifications, unreadCounts } from '../api/repository';
import { session } from '../api/session';
import { useSettings } from '../state/settings';
import { EmptyState, ErrorState, LoadingState, Page } from '../components/ui';
import { formatAgo } from '../domain/time';

export function NotificationsPage() {
  const { t, settings } = useSettings();
  const navigate = useNavigate();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const query = useQuery({ queryKey: ['notifications'], queryFn: () => notifications(), enabled: state.signedIn });
  const counts = useQuery({ queryKey: ['unread'], queryFn: unreadCounts, enabled: state.signedIn });

  return (
    <Page title={t('notifications')} back actions={
      <button type="button" className="icon-button" aria-label={t('refresh')} onClick={() => void query.refetch()}>⟳</button>
    }>
      {!state.signedIn && <button type="button" className="primary-button" onClick={() => navigate('/signin')}>{t('signIn')}</button>}
      {state.signedIn && counts.data && counts.data.notifications > 0 && (
        <div className="notice">{counts.data.notifications} {t('notifications')}</div>
      )}
      {state.signedIn && query.isPending && <LoadingState />}
      {state.signedIn && query.isError && <ErrorState onRetry={() => void query.refetch()} />}
      {state.signedIn && query.data?.length === 0 && <EmptyState title={t('noNotifications')} hint={t('noNotificationsHint')} />}
      {query.data?.map((n) => {
        const to = n.target?.kind === 'question' ? `/question/${n.target.id}`
          : n.target?.kind === 'profile' ? `/user/${n.target.id}` : null;
        const content = (
          <>
            <span className="body">
              <strong className={n.viewed ? '' : 'unread'}>{n.text}</strong>
              {n.note && <span>{n.note}</span>}
            </span>
            <span className="meta">{formatAgo(n.time, Date.now(), settings.lang, settings.countSeconds)}</span>
          </>
        );
        return to ? (
          <Link key={n.id} className="list-row" to={to}>{content}</Link>
        ) : (
          <div key={n.id} className="list-row">{content}</div>
        );
      })}
    </Page>
  );
}
