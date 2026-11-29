import { useParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { feedPage } from '../api/repository';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { EmptyState, ErrorState, LoadingState, Page, QuestionCard } from '../components/ui';

export function TopicPage() {
  const { name } = useParams();
  const topic = decodeURIComponent(name ?? '');
  const { t } = useSettings();
  const feed = useInfiniteQuery({
    queryKey: ['topic', topic],
    queryFn: ({ pageParam }) => feedPage({ topic, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages, pageParam) => {
      if (lastPage.length === 0) return undefined;
      const seen = new Set(allPages.slice(0, -1).flat().map((q) => q.id));
      const newCount = lastPage.filter((q) => !seen.has(q.id)).length;
      return newCount > 0 && lastPage.length >= 20 ? pageParam + 1 : undefined;
    },
    enabled: !!topic,
  });
  const pull = usePullToRefresh(() => feed.refetch());

  const all = feed.data?.pages.flat() ?? [];
  return (
    <Page title={topic ? `#${topic}` : t('topics')} back pull={pull}>
      {feed.isPending && <LoadingState />}
      {feed.isError && <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />}
      {!feed.isPending && !feed.isError && all.length === 0 && <EmptyState title={t('noQuestions')} hint={t('noQuestionsHint')} />}
      {all.map((q) => <QuestionCard key={q.id} question={q} />)}
      {feed.hasNextPage && (
        <button type="button" className="secondary-button" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
          {feed.isFetchingNextPage ? t('loading') : t('loadMore')}
        </button>
      )}
    </Page>
  );
}
