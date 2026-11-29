import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { feedPage, homeSections, suggestedTags } from '../api/repository';
import { session } from '../api/session';
import { tagFeeds } from '../state/tagFeeds';
import { cleaned, cleanTags, feedLabel, matchesFeed, MAX_TAGS, sortFeedItems, valid, type FeedOrder, type HotWindow, type TagFeed } from '../domain/tagFeed';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { Chips, Dialog, EmptyState, ErrorState, LoadingState, Page, QuestionCard } from '../components/ui';

type FeedTab = 'new' | 'hot' | 'unanswered';

export function FeedsPage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const feeds = useSyncExternalStore(tagFeeds.subscribe, tagFeeds.getState);
  const [tab, setTab] = useState<FeedTab>('new');
  const [topic, setTopic] = useState<string | null>(null);
  const [selectedFeed, setSelectedFeed] = useState<string | null>(null);
  const [editor, setEditor] = useState<TagFeed | null>(null);
  const [tagQuery, setTagQuery] = useState('');

  const sections = useQuery({ queryKey: ['home-sections', 'feeds'], queryFn: () => homeSections(1, state.signedIn) });
  const topics = [...new Set((sections.data ?? []).flatMap((s) => (s.topic ? [s.topic] : [])))].slice(0, 20);
  const activeFeed = feeds.find((f) => f.id === selectedFeed) ?? null;

  const feed = useInfiniteQuery({
    queryKey: ['feed-page', tab, topic, activeFeed?.id, activeFeed?.listKeyLike ?? activeFeed?.tags.join(','), activeFeed?.order, activeFeed?.window, activeFeed?.unansweredOnly, activeFeed?.excluded.join(',')],
    queryFn: async ({ pageParam }) => {
      if (activeFeed) {
        const sort = activeFeed.order === 'hot' ? 'hot' : 'new';
        const lists = await Promise.all(activeFeed.tags.map((tag) => feedPage({ sort, topic: tag, page: pageParam })));
        const seen = new Set<number>();
        return lists.flat().filter((q) => { if (seen.has(q.id)) return false; seen.add(q.id); return matchesFeed(activeFeed, q); });
      }
      return feedPage({ sort: tab === 'hot' ? 'hot' : 'new', topic: topic ?? undefined, page: pageParam });
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages, pageParam) => {
      if (lastPage.length === 0) return undefined;
      const seen = new Set(allPages.slice(0, -1).flat().map((q) => q.id));
      const newCount = lastPage.filter((q) => !seen.has(q.id)).length;
      return newCount > 0 ? pageParam + 1 : undefined;
    },
  });

  const suggestions = useQuery({
    queryKey: ['feed-tag-suggest', tagQuery],
    queryFn: () => suggestedTags(tagQuery),
    enabled: !!editor && tagQuery.trim().length >= 2,
  });
  const pull = usePullToRefresh(() => feed.refetch());

  const all = feed.data?.pages.flat() ?? [];
  const deduped = useMemo(() => {
    const seen = new Set<number>(); return all.filter((q) => { if (seen.has(q.id)) return false; seen.add(q.id); return true; });
  }, [all]);
  const shown = activeFeed ? sortFeedItems(activeFeed, deduped) : (tab === 'unanswered' ? deduped.filter((q) => q.answerCount === 0) : deduped);

  useEffect(() => { if (selectedFeed && !feeds.some((f) => f.id === selectedFeed)) setSelectedFeed(null); }, [feeds, selectedFeed]);

  function openNewFeed(seedTag?: string | null) {
    const id = tagFeeds.newId();
    setEditor({ id, name: seedTag || '', emoji: '', tags: seedTag ? cleanTags([seedTag]) : [], excluded: [], order: 'new', window: 'week', unansweredOnly: false });
    setTagQuery('');
  }

  function saveEditor() {
    if (!editor) return;
    const next = cleaned(editor);
    if (!valid(next)) return;
    if (tagFeeds.save(next)) { setSelectedFeed(next.id); setEditor(null); }
  }

  function updateEditor(patch: Partial<TagFeed>) { setEditor((cur) => cur ? { ...cur, ...patch } : cur); }
  function addEditorTag(raw: string) {
    if (!editor) return;
    const tags = cleanTags([...editor.tags, raw], MAX_TAGS);
    updateEditor({ tags });
    setTagQuery('');
  }

  return (
    <Page title={t('feeds')} pull={pull} actions={
      <div className="chips">
        <button type="button" className="icon-button" aria-label={t('refresh')} onClick={() => void feed.refetch()}>⟳</button>
        <button type="button" className="chip" onClick={() => openNewFeed(topic)}>{t('createFeed')}</button>
        <button type="button" className="icon-button" aria-label={t('ask')} onClick={() => navigate(state.signedIn ? '/ask' : '/signin')}>＋</button>
      </div>
    }>
      {feeds.length > 0 && (
        <div className="chips" role="group" aria-label={t('feeds')}>
          <button type="button" className="chip" aria-pressed={selectedFeed === null} onClick={() => setSelectedFeed(null)}>{t('allQuestions')}</button>
          {feeds.map((f) => (
            <button key={f.id} type="button" className="chip" aria-pressed={selectedFeed === f.id} onClick={() => setSelectedFeed(selectedFeed === f.id ? null : f.id)}>{feedLabel(f)}</button>
          ))}
        </div>
      )}

      {activeFeed ? (
        <div className="card">
          <div className="meta"><strong>{feedLabel(activeFeed)}</strong><span>{activeFeed.tags.map((x) => `#${x}`).join(' ')}</span></div>
          <div className="answer-actions">
            <button type="button" className="chip" onClick={() => setEditor(activeFeed)}>{t('editFeed')}</button>
            <button type="button" className="chip" onClick={() => { tagFeeds.remove(activeFeed.id); setSelectedFeed(null); }}>{t('delete')}</button>
            <button type="button" className="chip" aria-label={t('moveUp')} onClick={() => tagFeeds.move(activeFeed.id, -1)}>↑</button>
            <button type="button" className="chip" aria-label={t('moveDown')} onClick={() => tagFeeds.move(activeFeed.id, 1)}>↓</button>
          </div>
        </div>
      ) : (
        <>
          <Chips value={tab} onChange={(v) => setTab(v as FeedTab)} options={[
            { value: 'new', label: t('new') },
            { value: 'hot', label: t('hot') },
            { value: 'unanswered', label: `✨ ${t('unanswered')}` },
          ]} />
          {topics.length > 0 && (
            <div className="chips" role="group" aria-label={t('topics')}>
              <button type="button" className="chip" aria-pressed={topic === null} onClick={() => setTopic(null)}>{t('allQuestions')}</button>
              {topics.map((name) => (
                <button key={name} type="button" className="chip" aria-pressed={topic === name}
                  onClick={() => setTopic(topic === name ? null : name)}>#{name}</button>
              ))}
            </div>
          )}
        </>
      )}

      {feed.isPending && <LoadingState />}
      {feed.isError && <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />}
      {!feed.isPending && !feed.isError && shown.length === 0 && <EmptyState title={t('noQuestions')} hint={t('noQuestionsHint')} />}
      {shown.map((q) => <QuestionCard key={q.id} question={q} />)}
      {feed.hasNextPage && (
        <button type="button" className="secondary-button" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
          {feed.isFetchingNextPage ? t('loading') : t('loadMore')}
        </button>
      )}

      {editor && (
        <Dialog title={editor.name && feeds.some((f) => f.id === editor.id) ? t('editFeed') : t('createFeed')} onClose={() => setEditor(null)}>
          <div className="form">
            <div className="field"><label htmlFor="feed-name">{t('feedName')}</label><input id="feed-name" value={editor.name} maxLength={30} onChange={(e) => updateEditor({ name: e.target.value })} /></div>
            <div className="field"><label htmlFor="feed-emoji">{t('feedEmoji')}</label><input id="feed-emoji" value={editor.emoji} maxLength={4} onChange={(e) => updateEditor({ emoji: e.target.value })} /></div>
            <div className="field"><label htmlFor="feed-tags">{t('feedTags')}</label>
              <div className="chips">{editor.tags.map((tag) => <button key={tag} type="button" className="chip" onClick={() => updateEditor({ tags: editor.tags.filter((x) => x !== tag) })}>#{tag} ×</button>)}</div>
              <input id="feed-tags" value={tagQuery} onChange={(e) => setTagQuery(e.target.value)} placeholder={t('addTag')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addEditorTag(tagQuery); } }} />
              {suggestions.data && suggestions.data.length > 0 && <div className="chips">{suggestions.data.map((tag) => <button key={tag} type="button" className="chip" onClick={() => addEditorTag(tag)}>#{tag}</button>)}</div>}
            </div>
            <div className="field"><label htmlFor="feed-excluded">{t('feedExcluded')}</label>
              <div className="chips">{editor.excluded.map((tag) => <button key={tag} type="button" className="chip" onClick={() => updateEditor({ excluded: editor.excluded.filter((x) => x !== tag) })}>#{tag} ×</button>)}</div>
              <input id="feed-excluded" placeholder={t('addTag')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const v = (e.target as HTMLInputElement).value; updateEditor({ excluded: cleanTags([...editor.excluded, v], 15) }); (e.target as HTMLInputElement).value = ''; } }} />
            </div>
            <div className="field"><label>{t('feedOrder')}</label>
              <Chips value={editor.order} onChange={(v) => updateEditor({ order: v as FeedOrder })} options={[{ value: 'new', label: t('new') }, { value: 'hot', label: t('hot') }, { value: 'mixed', label: t('mixed') }]} />
            </div>
            {editor.order === 'hot' && <div className="field"><label>{t('hotWindow')}</label><Chips value={editor.window} onChange={(v) => updateEditor({ window: v as HotWindow })} options={[{ value: 'week', label: t('week') }, { value: 'month', label: t('month') }]} /></div>}
            <label className="chip"><input type="checkbox" checked={editor.unansweredOnly} onChange={(e) => updateEditor({ unansweredOnly: e.target.checked })} /> {t('unansweredOnly')}</label>
            {!valid(cleaned(editor)) && <div className="notice" role="status">{t('missingFields')}</div>}
            <div className="answer-actions">
              <button className="primary-button" type="button" disabled={!valid(cleaned(editor))} onClick={saveEditor}>{t('save')}</button>
              <button className="secondary-button" type="button" onClick={() => setEditor(null)}>{t('cancel')}</button>
            </div>
          </div>
        </Dialog>
      )}
    </Page>
  );
}
