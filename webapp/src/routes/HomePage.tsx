import { useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { feedPage, homeSections } from '../api/repository';
import { session } from '../api/session';
import { tagFeeds } from '../state/tagFeeds';
import { feedLabel } from '../domain/tagFeed';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { Chips, EmptyState, ErrorState, LoadingState, Page, QuestionCard } from '../components/ui';

export function HomePage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const feeds = useSyncExternalStore(tagFeeds.subscribe, tagFeeds.getState);
  const [tab, setTab] = useState('new');
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState<number | null>(null);

  const questions = useInfiniteQuery({
    queryKey: ['feed', tab, channel],
    queryFn: ({ pageParam }) => feedPage({
      sort: tab === 'hot' ? 'hot' : 'new',
      channelName: channel === null ? undefined : String(channel),
      page: pageParam,
    }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages, pageParam) => {
      if (lastPage.length === 0) return undefined;
      const seen = new Set(allPages.slice(0, -1).flat().map((q) => q.id));
      const newCount = lastPage.filter((q) => !seen.has(q.id)).length;
      return newCount > 0 && lastPage.length >= 20 ? pageParam + 1 : undefined;
    },
  });

  const hot = useQuery({ queryKey: ['hot'], queryFn: () => feedPage({ sort: 'hot' }) });
  const sections = useQuery({ queryKey: ['home-sections'], queryFn: () => homeSections(1, state.signedIn) });
  const pull = usePullToRefresh(async () => { await Promise.all([questions.refetch(), hot.refetch(), sections.refetch()]); });

  const all = questions.data?.pages.flat() ?? [];
  const shown = tab === 'unanswered' ? all.filter((q) => q.answerCount === 0) : all;
  const channels = sections.data?.flatMap((section) => section.questions.map((q) => q.channelId)) ?? [];
  const channelIds = [...new Set(channels.filter((id) => id > 0))].slice(0, 12);

  return (
    <Page
      title={t('appName')}
      pull={pull}
      actions={
        <>
          <button type="button" className="icon-button" aria-label={t('refresh')} onClick={() => { void questions.refetch(); void hot.refetch(); void sections.refetch(); }}>⟳</button>
          <button type="button" className="icon-button" aria-label={t('notifications')} onClick={() => navigate('/notifications')}>🔔</button>
          <button type="button" className="icon-button" aria-label={t('ask')} onClick={() => navigate(state.signedIn ? '/ask' : '/signin')}>＋</button>
        </>
      }
    >
      <form onSubmit={(event) => {
        event.preventDefault();
        const term = search.trim();
        if (term) navigate(`/topic/${encodeURIComponent(term)}`);
      }}>
        <input className="search" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={t('search')} aria-label={t('search')} />
      </form>

      {feeds.length > 0 && (
        <div className="chips" role="group" aria-label={t('feeds')}>
          {feeds.slice(0, 6).map((f) => <button key={f.id} type="button" className="chip" onClick={() => navigate('/feeds')}>{feedLabel(f)}</button>)}
        </div>
      )}

      <Chips
        value={channel === null ? 'all' : String(channel)}
        onChange={(value) => setChannel(value === 'all' ? null : Number(value))}
        options={[
          { value: 'all', label: t('new') },
          ...channelIds.map((id) => ({ value: String(id), label: `#${id}` })),
        ]}
      />

      <Chips value={tab} onChange={setTab} options={[
        { value: 'new', label: t('new') },
        { value: 'hot', label: t('hot') },
        { value: 'unanswered', label: `✨ ${t('unanswered')}` },
      ]} />

      {tab === 'new' && hot.data && hot.data.length > 0 && (
        <section aria-label={t('hot')}>
          <h2 className="section-title">{t('hot')}</h2>
          <div className="hot-strip">{hot.data.slice(0, 5).map((q) => <QuestionCard key={q.id} question={q} />)}</div>
        </section>
      )}

      {questions.isPending && <LoadingState />}
      {questions.isError && <ErrorState error={questions.error} onRetry={() => void questions.refetch()} />}
      {!questions.isPending && !questions.isError && shown.length === 0 && (
        <EmptyState title={t('noQuestions')} hint={t('noQuestionsHint')} />
      )}
      {shown.map((q) => <QuestionCard key={q.id} question={q} />)}
      {questions.hasNextPage && (
        <button type="button" className="secondary-button" disabled={questions.isFetchingNextPage} onClick={() => void questions.fetchNextPage()}>
          {questions.isFetchingNextPage ? t('loading') : t('loadMore')}
        </button>
      )}
    </Page>
  );
}
