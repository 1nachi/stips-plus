import { useParams } from 'react-router-dom';
import { useSyncExternalStore } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { feedPage } from '../api/repository';
import { session } from '../api/session';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { EmptyState, ErrorState, LoadingState, Page, QuestionCard } from '../components/ui';

export function MyListPage() {
  const { kind } = useParams();
  const { t } = useSettings();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const key = kind === 'ansed' ? 'ansed' : kind === 'pinned' ? 'pinned' : 'asked';
  const title = key === 'ansed' ? t('answers') : key === 'pinned' ? t('pins') : t('questions');

  const query = useInfiniteQuery({
    queryKey: ['mylist', key, state.userId],
    queryFn: ({ pageParam }) => feedPage({ myList: key, page: pageParam }),
    enabled: state.signedIn,
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages, pageParam) => {
      if (lastPage.length === 0) return undefined;
      const seen = new Set(allPages.slice(0, -1).flat().map((q) => q.id));
      const newCount = lastPage.filter((q) => !seen.has(q.id)).length;
      return newCount > 0 && lastPage.length >= 20 ? pageParam + 1 : undefined;
    },
  });
  const pull = usePullToRefresh(() => query.refetch());

  const items = query.data?.pages.flat() ?? [];

  return (
    <Page title={title} back pull={pull}>
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {!query.isPending && !query.isError && items.length === 0 && (
        <EmptyState title={t('noQuestions')} hint={t('noQuestionsHint')} />
      )}
      {items.map((q) => <QuestionCard key={q.id} question={q} />)}
      {query.hasNextPage && (
        <button type="button" className="secondary-button" onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? t('loading') : t('loadMore')}
        </button>
      )}
    </Page>
  );
}
