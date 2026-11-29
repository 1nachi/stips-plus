import { Link, useParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { feedPage, searchUsers } from '../api/repository';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { Avatar, EmptyState, ErrorState, LoadingState, Page, PagingControl, QuestionCard } from '../components/ui';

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
  const people = useQuery({
    queryKey: ['global-user-search', topic],
    queryFn: () => searchUsers(topic),
    enabled: topic.trim().length > 1,
    retry: false,
  });
  const pull = usePullToRefresh(() => feed.refetch());

  const all = feed.data?.pages.flat() ?? [];
  return (
    <Page title={topic ? `#${topic}` : t('topics')} back pull={pull}>
      {!!people.data?.length && (
        <section aria-label={t('searchPeople')}>
          <h2 className="section-title">{t('searchPeople')}</h2>
          {people.data.map((person) => person.userId && (
            <Link key={person.userId} className="list-row" to={`/user/${person.userId}`}>
              <Avatar author={person} />
              <span className="body"><strong>{person.nickname}</strong><span>{t('profile')}</span></span>
              <span>→</span>
            </Link>
          ))}
        </section>
      )}
      {feed.isPending && <LoadingState />}
      {feed.isError && <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />}
      {!feed.isPending && !feed.isError && all.length === 0 && <EmptyState title={t('noQuestions')} hint={t('noQuestionsHint')} />}
      {all.map((q) => <QuestionCard key={q.id} question={q} />)}
      <PagingControl query={feed} />
    </Page>
  );
}
