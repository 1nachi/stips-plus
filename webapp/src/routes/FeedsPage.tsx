import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { feedPage, homeSections, suggestedTags } from '../api/repository';
import { session } from '../api/session';
import { tagFeeds } from '../state/tagFeeds';
import { cleaned, cleanTags, feedLabel, MAX_TAGS, valid, type FeedOrder, type HotWindow, type TagFeed } from '../domain/tagFeed';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { Chips, EmptyState, ErrorState, LoadingState, Page, QuestionCard } from '../components/ui';
import type { Question } from '../domain/models';

type FeedTab = 'new' | 'hot' | 'unanswered';

function matchesFeed(feed: TagFeed, q: Question): boolean {
  if (feed.unansweredOnly && q.answerCount > 0) return false;
  const tags = new Set(q.topics.map((t) => t.toLowerCase()));
  if (feed.excluded.some((t) => tags.has(t.toLowerCase()))) return false;
  return feed.tags.some((t) => tags.has(t.toLowerCase()));
}

function sortFeed(feed: TagFeed, items: Question[]): Question[] {
  if (feed.order === 'hot') return [...items].sort((a, b) => b.answerCount - a.answerCount || (b.postedAt ?? 0) - (a.postedAt ?? 0));
  if (feed.order === 'mixed') {
    const byTag = feed.tags.map((tag) => items.filter((q) => q.topics.some((t) => t.toLowerCase() === tag.toLowerCase())));
    const out: Question[] = []; const seen = new Set<number>();
    for (let i = 0; out.length < items.length && i < 200; i++) {
      let added = false;
      for (const bucket of byTag) {
        const q = bucket[i]; if (!q || seen.has(q.id)) continue;
        seen.add(q.id); out.push(q); added = true;
      }
      if (!added && byTag.every((b) => i >= b.length)) break;
    }
    for (const q of items) if (!seen.has(q.id)) out.push(q);
    return out;
  }
  return [...items].sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0));
}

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
        const lists = await Promise.all(activeFeed.tags.map((tag) => feedPage({ sort: activeFeed.order === 'hot' ? 'hot' : 'new', topic: tag, page: pageParam })));
        const seen = new Set<number>();
        return lists.flat().filter((q) => { if (seen.has(q.id)) return false; seen.add(q.id); return matchesFeed(activeFeed, q); });
      }
      return feedPage({ sort: tab === 'hot' ? 'hot' : 'new', topic: topic ?? undefined, page: pageParam });
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, _all, pageParam) => lastPage.length > 0 ? pageParam + 1 : undefined,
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
  const shown = activeFeed ? sortFeed(activeFeed, deduped) : (tab === 'unanswered' ? deduped.filter((q) => q.answerCount === 0) : deduped);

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
            <button type="button" className="chip" onClick={() => tagFeeds.move(activeFeed.id, -1)}>↑</button>
            <button type="button" className="chip" onClick={() => tagFeeds.move(activeFeed.id, 1)}>↓</button>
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
        <button type="button" className="secondary-button" onClick={() => void feed.fetchNextPage()}>
          {feed.isFetchingNextPage ? t('loading') : t('loadMore')}
        </button>
      )}

      {editor && (
        <div className="card form" role="dialog" aria-label={t('editFeed')}>
          <h3>{editor.name && feeds.some((f) => f.id === editor.id) ? t('editFeed') : t('createFeed')}</h3>
          <div className="field"><label>{t('feedName')}</label><input value={editor.name} onChange={(e) => updateEditor({ name: e.target.value })} /></div>
          <div className="field"><label>{t('feedEmoji')}</label><input value={editor.emoji} onChange={(e) => updateEditor({ emoji: e.target.value })} /></div>
          <div className="field"><label>{t('feedTags')}</label>
            <div className="chips">{editor.tags.map((tag) => <button key={tag} type="button" className="chip" onClick={() => updateEditor({ tags: editor.tags.filter((x) => x !== tag) })}>#{tag} ×</button>)}</div>
            <input value={tagQuery} onChange={(e) => setTagQuery(e.target.value)} placeholder={t('addTag')} />
            {suggestions.data && suggestions.data.length > 0 && <div className="chips">{suggestions.data.map((tag) => <button key={tag} type="button" className="chip" onClick={() => addEditorTag(tag)}>#{tag}</button>)}</div>}
          </div>
          <div className="field"><label>{t('feedExcluded')}</label>
            <div className="chips">{editor.excluded.map((tag) => <button key={tag} type="button" className="chip" onClick={() => updateEditor({ excluded: editor.excluded.filter((x) => x !== tag) })}>#{tag} ×</button>)}</div>
            <input placeholder={t('addTag')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const v = (e.target as HTMLInputElement).value; updateEditor({ excluded: cleanTags([...editor.excluded, v], 15) }); (e.target as HTMLInputElement).value = ''; } }} />
          </div>
          <div className="field"><label>{t('feedOrder')}</label>
            <Chips value={editor.order} onChange={(v) => updateEditor({ order: v as FeedOrder })} options={[{ value: 'new', label: t('new') }, { value: 'hot', label: t('hot') }, { value: 'mixed', label: t('mixed') }]} />
          </div>
          {editor.order === 'hot' && <div className="field"><label>{t('hotWindow')}</label><Chips value={editor.window} onChange={(v) => updateEditor({ window: v as HotWindow })} options={[{ value: 'week', label: t('week') }, { value: 'month', label: t('month') }]} /></div>}
          <label className="chip"><input type="checkbox" checked={editor.unansweredOnly} onChange={(e) => updateEditor({ unansweredOnly: e.target.checked })} /> {t('unansweredOnly')}</label>
          <div className="answer-actions">
            <button className="primary-button" type="button" disabled={!valid(cleaned(editor))} onClick={saveEditor}>{t('save')}</button>
            <button className="secondary-button" type="button" onClick={() => setEditor(null)}>{t('cancel')}</button>
          </div>
        </div>
      )}
    </Page>
  );
}
