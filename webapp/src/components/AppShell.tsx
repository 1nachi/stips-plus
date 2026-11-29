import { useEffect, useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { session } from '../api/session';
import { unreadCounts } from '../api/repository';
import { rateGuard, RateGuard } from '../api/rateGuard';
import { ApiError } from '../api/errors';
import { SessionExpiredBanner } from './ui';
import { useSettings } from '../state/settings';
import type { StringKey } from '../i18n/strings';

const tabs: { to: string; key: StringKey; glyph: string; route: string }[] = [
  { to: '/', key: 'home', glyph: '⌂', route: '/' },
  { to: '/feeds', key: 'feeds', glyph: '≋', route: '/feeds' },
  { to: '/penpals', key: 'penPals', glyph: '☍', route: '/penpals' },
  { to: '/chats', key: 'chats', glyph: '💬', route: '/chats' },
  { to: '/profile', key: 'profile', glyph: '◉', route: '/profile' },
];

function RateLimitBanner() {
  const { t } = useSettings();
  const [tick, setTick] = useState(0);
  const paused = useSyncExternalStore(rateGuard.subscribe, () => rateGuard.paused);
  const endsAt = useSyncExternalStore(rateGuard.subscribe, () => rateGuard.pauseEndsAt);
  useEffect(() => {
    if (!paused) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [paused]);
  if (!paused) return null;
  void tick;
  return <div className="notice rate-banner" role="status">{t('rateLimited')} {RateGuard.clock(Math.max(0, endsAt - Date.now()))}</div>;
}

export function AppShell() {
  const { t } = useSettings();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const { data: counts } = useQuery({
    queryKey: ['unread'],
    queryFn: unreadCounts,
    enabled: state.signedIn,
    retry: (failureCount, error) => !(error instanceof ApiError && error.isAuth()) && failureCount < 1,
    refetchInterval: () => rateGuard.allowBackground() ? 10_000 : 30_000,
    staleTime: 5_000,
  });

  return (
    <div className="app">
      <RateLimitBanner />
      {state.expired && <SessionExpiredBanner />}
      <Outlet />
      <nav className="bottom-nav" aria-label={t('home')}>
        {tabs.map((tab) => {
          const badge = tab.key === 'chats' ? counts?.messages : undefined;
          return (
            <NavLink key={tab.to} to={tab.to} end={tab.to === '/'} className="tab" aria-label={t(tab.key)}>
              <span className="glyph" aria-hidden="true">{tab.glyph}</span>
              <span>{t(tab.key)}</span>
              {!!badge && badge > 0 && <span className="badge-dot">{badge > 9 ? '9+' : badge}</span>}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
