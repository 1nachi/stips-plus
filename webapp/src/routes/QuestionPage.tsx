import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { answerRevisions, answers, deleteItem, detachAnswer, detachQuestion, editAnswer, editQuestion, hideItem, postAnswer, question, reportItem, sendFlower, setFollowing, setPinned, suggestedTags, vote } from '../api/repository';
import { session } from '../api/session';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { blocks } from '../state/blocks';
import { checkAnswer, hasRepeatedLetters } from '../domain/answerRules';
import { exportThreadMarkdown } from '../domain/export';
import { linkifyText, sanitizeHref, stripEmojis } from '../domain/text';
import { AnswerCard, AuthorLine, Chips, CoverImage, Dialog, EmptyState, ErrorState, LoadingState, Page } from '../components/ui';
import type { Answer, AnswerRevision, Question } from '../domain/models';

export function QuestionPage() {
  const { id } = useParams();
  const questionId = Number(id);
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const { t } = useSettings();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [sort, setSort] = useState('site');
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [editing, setEditing] = useState<Answer | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [reportFor, setReportFor] = useState<{ objType: 'ask' | 'ans'; id: number } | null>(null);
  const [reportText, setReportText] = useState('');
  const [historyFor, setHistoryFor] = useState<Answer | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const [editQ, setEditQ] = useState<Question | null>(null);
  const [editQTagQuery, setEditQTagQuery] = useState('');
  const blockState = useSyncExternalStore(blocks.subscribe, blocks.getState);
  const noticeTimer = useRef<number | null>(null);

  function showNotice(value: string) {
    setNotice(value);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2500);
  }
  useEffect(() => () => { if (noticeTimer.current) window.clearTimeout(noticeTimer.current); }, []);

  const history = useQuery({
    queryKey: ['answer-history', historyFor?.id],
    queryFn: () => answerRevisions(historyFor!.id),
    enabled: historyFor !== null,
  });

  const q = useQuery({
    queryKey: ['question', questionId], queryFn: () => question(questionId),
    enabled: Number.isFinite(questionId), staleTime: 60_000,
  });
  const a = useQuery({ queryKey: ['answers', questionId], queryFn: () => answers(questionId), enabled: Number.isFinite(questionId) });
  const pull = usePullToRefresh(async () => { await Promise.all([q.refetch(), a.refetch()]); });

  useEffect(() => {
    if (!a.data?.length) return;
    const hash = location.hash.match(/^#answer-(\d+)$/);
    if (!hash) return;
    const answerId = Number(hash[1]);
    const exists = a.data.some((ans) => ans.id === answerId);
    if (!exists) return;
    const el = document.getElementById(`answer-${answerId}`);
    if (!el) return;
    setFocus(answerId);
    requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      (el.querySelector('button, [href], input, [tabindex]:not([tabindex="-1"])') as HTMLElement | null)?.focus?.();
    });
  }, [a.data, location.hash]);

  function jumpTo(depth: number, index: number) {
    const target = list[index - depth];
    if (!target) { showNotice(t('noAnswers')); return; }
    setFocus(target.id);
    const el = document.getElementById(`answer-${target.id}`);
    if (!el) { showNotice(t('noAnswers')); return; }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    (el.querySelector('button, [href], input, [tabindex]:not([tabindex="-1"])') as HTMLElement | null)?.focus?.();
  }

  const invalidate = () => {
    void client.invalidateQueries({ queryKey: ['answers', questionId] });
    void client.invalidateQueries({ queryKey: ['question', questionId] });
    void client.invalidateQueries({ queryKey: ['feed-page'] });
    void client.invalidateQueries({ queryKey: ['feed'] });
    void client.invalidateQueries({ queryKey: ['mylist'] });
  };

  function validLink(value: string): boolean {
    if (!value.trim()) return true;
    try { const u = new URL(value.trim()); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; }
  }

  const post = useMutation({
    mutationFn: (draft: { text: string; link: string; anonymous: boolean }) =>
      postAnswer(questionId, draft.text, draft.anonymous, draft.link.trim() || undefined),
    onMutate: async (draft) => {
      setComposerError(null);
      await client.cancelQueries({ queryKey: ['answers', questionId] });
      const previous = client.getQueryData<Answer[]>(['answers', questionId]);
      const temp: Answer = {
        id: -Date.now(), questionId, text: draft.text, postedAt: Date.now(), score: 0, userVote: 0, flowered: false,
        author: { nickname: draft.anonymous ? t('anonymous') : (state.nickname || ''), userId: draft.anonymous ? null : state.userId, photoStamp: null, anonymous: draft.anonymous, online: true, branding: null, highlightName: false, platform: false },
        links: draft.link.trim() ? [{ url: draft.link.trim(), title: null }] : [],
        canEdit: false, isOwner: true, canDelete: false, canReport: false, byAsker: false, edited: false, parentTitle: null,
      };
      client.setQueryData<Answer[]>(['answers', questionId], (old = []) => [...old, temp]);
      return { previous };
    },
    onError: (_err, _draft, ctx) => { if (ctx?.previous) client.setQueryData(['answers', questionId], ctx.previous); },
    onSuccess: () => {
      setText(''); setLink(''); setAnonymous(false);
      window.setTimeout(() => (document.getElementById('answer-composer') as HTMLElement | null)?.focus(), 0);
    },
    onSettled: invalidate,
  });

  const edit = useMutation({
    mutationFn: ({ id: answerId, text: next }: { id: number; text: string }) => editAnswer(answerId, next),
    onMutate: async ({ id: answerId, text: next }) => {
      await client.cancelQueries({ queryKey: ['answers', questionId] });
      const previous = client.getQueryData<Answer[]>(['answers', questionId]);
      client.setQueryData<Answer[]>(['answers', questionId], (old = []) => old.map((a) => a.id === answerId ? { ...a, text: next, edited: true } : a));
      return { previous };
    },
    onError: (_err, _vars, ctx) => { if (ctx?.previous) client.setQueryData(['answers', questionId], ctx.previous); },
    onSuccess: (_v, vars) => {
      setEditing(null);
      window.setTimeout(() => {
        const el = document.getElementById(`answer-${vars.id}`);
        (el?.querySelector('button, [href], input, [tabindex]:not([tabindex="-1"])') as HTMLElement | null)?.focus?.();
      }, 0);
    },
    onSettled: invalidate,
  });

  const voteMutation = useMutation({
    mutationFn: ({ answerId, value }: { answerId: number; value: number }) => vote(answerId, value),
    onMutate: async ({ answerId, value }) => {
      await client.cancelQueries({ queryKey: ['answers', questionId] });
      const previous = client.getQueryData<Answer[]>(['answers', questionId]);
      client.setQueryData<Answer[]>(['answers', questionId], (old = []) => old.map((a) => {
        if (a.id !== answerId) return a;
        const nextVote = a.userVote === value ? 0 : value;
        return { ...a, userVote: nextVote, score: a.score + (nextVote - a.userVote) };
      }));
      return { previous };
    },
    onError: (_err, _vars, ctx) => { if (ctx?.previous) client.setQueryData(['answers', questionId], ctx.previous); },
    onSettled: invalidate,
  });

  const flowerMutation = useMutation({
    mutationFn: (answerId: number) => sendFlower(answerId),
    onMutate: async (answerId) => {
      const previous = client.getQueryData<Answer[]>(['answers', questionId]);
      client.setQueryData<Answer[]>(['answers', questionId], (old = []) => old.map((a) => a.id === answerId ? { ...a, flowered: true } : a));
      return { previous };
    },
    onError: (_err, _vars, ctx) => { if (ctx?.previous) client.setQueryData(['answers', questionId], ctx.previous); },
    onSettled: invalidate,
  });

  const pinMutation = useMutation({
    mutationFn: ({ id, pinned }: { id: number; pinned: boolean }) => setPinned(id, pinned),
    onMutate: async ({ pinned }) => {
      await client.cancelQueries({ queryKey: ['question', questionId] });
      const previous = client.getQueryData<Question>(['question', questionId]);
      client.setQueryData<Question>(['question', questionId], (old) => old ? { ...old, userPinned: pinned } : old);
      return { previous };
    },
    onError: (_err, _vars, ctx) => { if (ctx?.previous) client.setQueryData(['question', questionId], ctx.previous); },
    onSettled: invalidate,
  });

  const report = useMutation({
    mutationFn: ({ objType, id, reason }: { objType: 'ask' | 'ans'; id: number; reason: string }) => reportItem(objType, id, reason),
    onSuccess: (_v, vars) => {
      setReportFor(null); setReportText(''); showNotice(t('reportSent'));
      window.setTimeout(() => {
        const selector = vars.objType === 'ans' ? `#answer-${vars.id} button, #answer-${vars.id} [href]` : '#question-edit-btn, .top-bar button';
        (document.querySelector(selector) as HTMLElement | null)?.focus?.();
      }, 0);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ objType, id }: { objType: 'ask' | 'ans'; id: number }) => deleteItem(objType, id),
    onSuccess: (_v, vars) => {
      if (vars.objType === 'ask') { showNotice(t('deleted')); navigate('/'); }
      else {
        showNotice(t('deleted')); invalidate();
        window.setTimeout(() => (document.getElementById('answer-composer') as HTMLElement | null)?.focus(), 0);
      }
    },
    onError: () => showNotice(t('errorTitle')),
  });

  const detachMutation = useMutation({
    mutationFn: ({ objType, id }: { objType: 'ask' | 'ans'; id: number }) => objType === 'ask' ? detachQuestion(id) : detachAnswer(id),
    onSuccess: (_v, vars) => {
      showNotice(t('detached')); invalidate();
      if (vars.objType === 'ans') window.setTimeout(() => (document.getElementById('answer-composer') as HTMLElement | null)?.focus(), 0);
    },
    onError: () => showNotice(t('errorTitle')),
  });

  const editQuestionMutation = useMutation({
    mutationFn: (next: Question) => editQuestion(next.id, next.title, next.body, next.topics, next.link),
    onSuccess: () => { setEditQ(null); showNotice(t('saved')); invalidate(); window.setTimeout(() => document.getElementById('question-edit-btn')?.focus(), 0); },
    onError: () => showNotice(t('errorTitle')),
  });

  const editQTags = useQuery({
    queryKey: ['edit-q-tags', editQTagQuery],
    queryFn: () => suggestedTags(editQTagQuery),
    enabled: !!editQ && editQTagQuery.trim().length >= 2,
  });

  const list = useMemo(() => {
    const base = (a.data ?? []).filter((ans) => !blocks.isBlocked('ans', ans.id, ans.author.userId));
    if (sort === 'new') return [...base].sort((x, y) => (y.postedAt ?? 0) - (x.postedAt ?? 0));
    if (sort === 'votes') return [...base].sort((x, y) => y.score - x.score);
    return base;
  }, [a.data, sort, blockState]);

  if (q.isPending) return <Page title={t('loading')} back><LoadingState /></Page>;
  if (q.isError || !q.data) return <Page title={t('errorTitle')} back><ErrorState error={q.error} onRetry={() => void q.refetch()} /></Page>;

  const item = q.data;

  async function shareQuestion() {
    const url = `https://stips.co.il/ask/${item.id}`;
    if (navigator.share) {
      try { await navigator.share({ title: item.title, url }); return; } catch { /* user cancelled or unsupported */ }
    }
    await navigator.clipboard?.writeText(url);
    showNotice(t('copied'));
  }

  async function copyQuestionLink() {
    await navigator.clipboard?.writeText(`https://stips.co.il/ask/${item.id}`);
    showNotice(t('copied'));
  }

  async function shareAnswer(answer: Answer) {
    const url = `https://stips.co.il/ask/${item.id}#answer-${answer.id}`;
    if (navigator.share) {
      try { await navigator.share({ title: item.title, text: answer.text.slice(0, 120), url }); return; } catch { /* ignore */ }
    }
    await navigator.clipboard?.writeText(url);
    showNotice(t('copied'));
  }

  async function copyExport() {
    await navigator.clipboard?.writeText(exportThreadMarkdown(item, list));
    showNotice(t('copied'));
  }

  function submitComposer() {
    const trimmed = text.trim();
    const problem = checkAnswer(trimmed);
    if (problem) {
      setComposerError(problem === 'empty' ? t('answerEmpty') : problem === 'tooLong' ? t('answerTooLong') : t('answerRepeated'));
      return;
    }
    if (!validLink(link)) { setComposerError(t('invalidLink')); return; }
    post.mutate({ text: trimmed, link: link.trim(), anonymous });
  }

  return (
    <Page title={item.title || t('answers')} back pull={pull} actions={
      <div className="chips">
        <button type="button" className="icon-button" aria-label={t('share')} onClick={() => void shareQuestion()}>⇪</button>
        <button type="button" className="chip" onClick={() => void copyQuestionLink()}>{t('copyLink')}</button>
        <button type="button" className="chip" onClick={() => setExportOpen(true)}>{t('export')}</button>
        {state.signedIn && item.canReport && <button type="button" className="chip" onClick={() => { setReportFor({ objType: 'ask', id: item.id }); setReportText(''); }}>{t('report')}</button>}
      </div>
    }>
      {notice && <div className="notice" role="status">{notice}</div>}
      <CoverImage question={item} large onOpen={() => setImageOpen(true)} />
      <article className="card">
        <h2 className="hero-title">{item.title}</h2>
        {item.body && <p className="rich-text">{linkifyText(item.body).map((part, i) => {
          if (part.type !== 'link') return <span key={i}>{part.value}</span>;
          const href = sanitizeHref(part.value);
          return href ? <a key={i} href={href} target="_blank" rel="noreferrer noopener">{part.value}</a> : <span key={i}>{part.value}</span>;
        })}</p>}
        <div className="meta">
          <AuthorLine author={item.author} time={item.postedAt} />
          {item.link && <a href={item.link} target="_blank" rel="noreferrer noopener">🔗 {t('link')}</a>}
        </div>
        <div className="meta">
          {item.topics.filter((topic) => topic.trim()).map((topic) => (
            <Link key={topic} className="tag" to={`/topic/${encodeURIComponent(topic)}`}>#{topic}</Link>
          ))}
        </div>
        {state.signedIn && (
          <div className="answer-actions">
            <button type="button" className="chip" aria-pressed={item.userPinned}
              onClick={() => pinMutation.mutate({ id: item.id, pinned: !item.userPinned })}>
              📌 {item.userPinned ? t('unpin') : t('pin')}
            </button>
            <button type="button" className="chip" onClick={() => void setFollowing(item.id, true)}>🔔 {t('follow')}</button>
            {item.canEdit && <button type="button" className="chip" id="question-edit-btn" onClick={() => { setEditQ({ ...item }); setEditQTagQuery(''); }}>✎ {t('edit')}</button>}
            {item.canDelete && <button type="button" className="chip" onClick={() => { if (window.confirm(t('confirmDelete'))) deleteMutation.mutate({ objType: 'ask', id: item.id }); }}>{t('delete')}</button>}
            {item.isOwner && <button type="button" className="chip" onClick={() => { if (window.confirm(t('confirmDetach'))) detachMutation.mutate({ objType: 'ask', id: item.id }); }}>{t('detach')}</button>}
          </div>
        )}
      </article>

      <h2 className="section-title">{t('answers')} · {item.answerCount}</h2>
      <Chips value={sort} onChange={setSort} options={[
        { value: 'site', label: 'Stips' }, { value: 'new', label: t('new') }, { value: 'votes', label: t('flowers') },
      ]} />

      {a.isPending && <LoadingState />}
      {a.isError && <ErrorState error={a.error} onRetry={() => void a.refetch()} />}
      {!a.isPending && !a.isError && list.length === 0 && (
        <EmptyState title={t('noAnswers')} hint={t('noAnswersHint')} />
      )}
      {list.map((answer, index) => editing?.id === answer.id ? (
        <form key={answer.id} className="card form" onSubmit={(event) => {
          event.preventDefault();
          const next = editing.text.trim();
          const problem = checkAnswer(next);
          if (problem) { showNotice(problem === 'tooLong' ? t('answerTooLong') : problem === 'repeatedLetters' ? t('answerRepeated') : t('answerEmpty')); return; }
          edit.mutate({ id: editing.id, text: next });
        }}>
          <textarea aria-label={t('answer')} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
          <div className="answer-actions">
            <button className="primary-button" type="submit" disabled={edit.isPending}>{t('save')}</button>
            <button className="secondary-button" type="button" onClick={() => setEditing(null)}>{t('cancel')}</button>
          </div>
        </form>
      ) : (
        <AnswerCard
          key={answer.id}
          answer={answer}
          highlight={focus === answer.id}
          onVote={state.signedIn ? (value) => voteMutation.mutate({ answerId: answer.id, value }) : undefined}
          onFlower={state.signedIn && item.isOwner ? () => flowerMutation.mutate(answer.id) : undefined}
          onReply={state.signedIn ? () => {
            setText((current) => `${current}${current ? '\n' : ''}^ `);
            (document.getElementById('answer-composer') as HTMLTextAreaElement | null)?.focus();
          } : undefined}
          onJump={(depth) => jumpTo(depth, index)}
          onEdit={answer.canEdit ? () => setEditing({ ...answer, text: answer.text }) : undefined}
          onCopy={() => { void navigator.clipboard?.writeText(answer.text); showNotice(t('copied')); }}
          onShare={() => void shareAnswer(answer)}
          onHistory={answer.edited ? () => setHistoryFor(answer) : undefined}
          onReport={state.signedIn && answer.canReport ? () => { setReportFor({ objType: 'ans', id: answer.id }); setReportText(''); } : undefined}
          onHide={state.signedIn && !answer.isOwner ? () => {
            blocks.block('ans', answer.id);
            void hideItem('ans', answer.id).catch(() => {});
            showNotice(t('hideDone'));
            invalidate();
          } : undefined}
          onHideUser={state.signedIn && !answer.isOwner && answer.author.userId ? () => {
            blocks.block('ans', answer.id, answer.author.userId);
            void hideItem('ans', answer.id, answer.author.userId).catch(() => {});
            showNotice(t('hideDone'));
            invalidate();
          } : undefined}
          onDelete={state.signedIn && answer.canDelete ? () => { if (window.confirm(t('confirmDelete'))) deleteMutation.mutate({ objType: 'ans', id: answer.id }); } : undefined}
          onDetach={state.signedIn && answer.isOwner ? () => { if (window.confirm(t('confirmDetach'))) detachMutation.mutate({ objType: 'ans', id: answer.id }); } : undefined}
        />
      ))}

      {state.signedIn ? (
        <form className="form" onSubmit={(event) => { event.preventDefault(); submitComposer(); }}>
          <textarea id="answer-composer" aria-label={t('typeAnswer')} placeholder={t('typeAnswer')} value={text}
            onChange={(e) => { setText(e.target.value); if (composerError) setComposerError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submitComposer(); } }} />
          <div className="field">
            <label htmlFor="answer-link">{t('link')} ({t('optional')})</label>
            <input id="answer-link" type="url" value={link} onChange={(e) => { setLink(e.target.value); if (composerError) setComposerError(null); }} />
          </div>
          <label className="chip"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} /> {t('anonymous')}</label>
          {composerError && <div className="notice" role="alert">{composerError}</div>}
          <button className="primary-button" type="submit" disabled={post.isPending || !text.trim()}>
            {post.isPending ? t('posting') : t('answer')}
          </button>
          {post.isError && <ErrorState error={post.error} />}
        </form>
      ) : (
        <button type="button" className="primary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signIn')}</button>
      )}

      {reportFor && (
        <Dialog title={t('report')} onClose={() => setReportFor(null)}>
          <div className="form">
            <h3>{t('report')}</h3>
            <textarea aria-label={t('reportHint')} placeholder={t('reportHint')} value={reportText} onChange={(e) => setReportText(e.target.value)} />
            <div className="answer-actions">
              <button className="primary-button" type="button" disabled={reportText.trim().length < 5 || report.isPending}
                onClick={() => report.mutate({ objType: reportFor.objType, id: reportFor.id, reason: reportText.trim() })}>{t('send')}</button>
              <button className="secondary-button" type="button" onClick={() => setReportFor(null)}>{t('cancel')}</button>
            </div>
          </div>
        </Dialog>
      )}

      {historyFor && (
        <Dialog title={t('history')} onClose={() => setHistoryFor(null)}>
          <div className="form">
            <h3>{t('history')}</h3>
            {history.isPending && <LoadingState />}
            {history.isError && <ErrorState error={history.error} onRetry={() => void history.refetch()} />}
            {!history.isPending && !history.isError && (history.data?.length ?? 0) === 0 && <p>{t('historyEmpty')}</p>}
            {history.data?.map((rev, i) => <RevisionCard key={i} revision={rev} />)}
            <div className="answer-actions"><button className="secondary-button" type="button" onClick={() => setHistoryFor(null)}>{t('cancel')}</button></div>
          </div>
        </Dialog>
      )}

      {exportOpen && (
        <Dialog title={t('exportThread')} onClose={() => setExportOpen(false)}>
          <div className="form">
            <h3>{t('exportThread')}</h3>
            <p>{t('exportHint')}</p>
            <textarea aria-label={t('exportThread')} readOnly value={exportThreadMarkdown(item, list)} rows={10} />
            <div className="answer-actions">
              <button className="primary-button" type="button" onClick={() => void copyExport()}>{t('copy')}</button>
              <button className="secondary-button" type="button" onClick={() => setExportOpen(false)}>{t('cancel')}</button>
            </div>
          </div>
        </Dialog>
      )}

      {imageOpen && item.cover && (
        <Dialog title={item.title || 'Question'} onClose={() => setImageOpen(false)}>
          <button type="button" className="icon-button lightbox-close" aria-label={t('cancel')} onClick={() => setImageOpen(false)}>×</button>
          <img className="dialog-image" src={(item.cover.kind === 'stips' ? `https://cdn.stips.co.il/photos/z/${item.cover.photoId}.jpg` : item.cover.medium.replace(/([?&])w=\d+/, '$1w=1080'))} alt="" />
        </Dialog>
      )}

      {editQ && (
        <Dialog title={t('editQuestion')} onClose={() => setEditQ(null)}>
          <div className="form">
            <h3>{t('editQuestion')}</h3>
            <div className="field"><label htmlFor="edit-q-title">{t('askTitle')}</label><input id="edit-q-title" value={editQ.title} onChange={(e) => setEditQ({ ...editQ, title: stripEmojis(e.target.value).slice(0, 120) })} maxLength={120} /></div>
            <div className="field"><label htmlFor="edit-q-body">{t('askBody')}</label><textarea id="edit-q-body" value={editQ.body} onChange={(e) => setEditQ({ ...editQ, body: stripEmojis(e.target.value).slice(0, 2000) })} maxLength={2000} /></div>
            <div className="field"><label htmlFor="edit-q-link">{t('askLink')}</label><input id="edit-q-link" type="url" value={editQ.link ?? ''} onChange={(e) => setEditQ({ ...editQ, link: e.target.value || null })} /></div>
            <div className="field"><label>{t('tags')}</label>
              <div className="chips">{editQ.topics.map((tag) => <button key={tag} type="button" className="chip" onClick={() => setEditQ({ ...editQ, topics: editQ.topics.filter((x) => x !== tag) })}>#{tag} ×</button>)}</div>
              <input value={editQTagQuery} onChange={(e) => setEditQTagQuery(e.target.value)} placeholder={t('addTag')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const clean = e.currentTarget.value.trim(); if (clean && !editQ.topics.includes(clean) && editQ.topics.length < 15) setEditQ({ ...editQ, topics: [...editQ.topics, clean] }); setEditQTagQuery(''); } }} />
              {editQTags.data && editQTags.data.length > 0 && <div className="chips">{editQTags.data.map((tag) => <button key={tag} type="button" className="chip" onClick={() => { if (!editQ.topics.includes(tag) && editQ.topics.length < 15) setEditQ({ ...editQ, topics: [...editQ.topics, tag] }); setEditQTagQuery(''); }}>#{tag}</button>)}</div>}
            </div>
            {(() => {
              const titleLen = editQ.title.trim().length;
              const body = editQ.body;
              const bodyProblem = body.length > 2000 ? 'tooLong' : hasRepeatedLetters(body) ? 'repeatedLetters' : null;
              const titleProblem = titleLen < 10 ? 'short' : titleLen > 120 ? 'long' : hasRepeatedLetters(editQ.title) ? 'repeated' : null;
              const linkProblem = editQ.link?.trim() && !/^https?:\/\/\S+\.\S+/.test(editQ.link.trim()) ? 'link' : null;
              const disabled = editQuestionMutation.isPending || !!titleProblem || !!bodyProblem || !!linkProblem || editQ.topics.length === 0;
              return <>
                {titleProblem === 'short' && <div className="notice" role="status">{t('titleTooShort')}</div>}
                {titleProblem === 'long' && <div className="notice" role="status">{t('titleTooLong')}</div>}
                {titleProblem === 'repeated' && <div className="notice" role="status">{t('answerRepeated')}</div>}
                {bodyProblem === 'tooLong' && <div className="notice" role="status">{t('bodyTooLong')}</div>}
                {bodyProblem === 'repeatedLetters' && <div className="notice" role="status">{t('answerRepeated')}</div>}
                {linkProblem && <div className="notice" role="status">{t('invalidLink')}</div>}
                {editQ.topics.length === 0 && <div className="notice" role="status">{t('missingFields')}</div>}
                <div className="answer-actions">
                  <button className="primary-button" type="button" disabled={disabled} onClick={() => editQuestionMutation.mutate({ ...editQ, title: editQ.title.trim(), body: editQ.body.trim(), link: editQ.link?.trim() || null, topics: editQ.topics.map((x) => x.trim()).filter(Boolean).slice(0, 15) })}>{t('save')}</button>
                  <button className="secondary-button" type="button" onClick={() => setEditQ(null)}>{t('cancel')}</button>
                </div>
              </>;
            })()}
          </div>
        </Dialog>
      )}
    </Page>
  );
}

function RevisionCard({ revision }: { revision: AnswerRevision }) {
  const { t } = useSettings();
  const editorLabel = revision.editor === 'owner' ? t('editedByOwner')
    : revision.editor === 'moderator' ? t('editedByModerator')
    : revision.editor === 'platformAdmin' ? t('editedByPlatform')
    : revision.editor;
  return (
    <div className="card" style={{ marginBlock: '8px 0' }}>
      <div className="meta">{editorLabel && <span className="pill">{editorLabel}</span>} {revision.timeText && <span>{revision.timeText}</span>}</div>
      {revision.text && <p>{revision.text}</p>}
      {revision.links?.map((link) => <a key={link.url} href={link.url} target="_blank" rel="noreferrer noopener">🔗 {link.title || link.url}</a>)}
    </div>
  );
}
