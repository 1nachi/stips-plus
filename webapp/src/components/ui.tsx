import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSettings } from '../state/settings';
import { session } from '../api/session';
import { ApiError } from '../api/errors';
import { avatarUrl, coverUrl, type Answer, type Author, type Question } from '../domain/models';
import { linkifyText, replyDepth, sanitizeHref } from '../domain/text';
import { formatAgo } from '../domain/time';

export function IconButton({ label, children, onClick }: { label: string; children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" className="icon-button" aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  );
}

export function Page({ title, children, back = false, actions, pull }: {
  title: string; children: ReactNode; back?: boolean; actions?: ReactNode;
  pull?: { pulling: number; refreshing: boolean };
}) {
  const navigate = useNavigate();
  const { t } = useSettings();
  return (
    <>
      <header className="top-bar">
        {back && <IconButton label={t('back')} onClick={() => navigate(-1)}>←</IconButton>}
        <h1>{title}</h1>
        {actions}
      </header>
      <main className="screen">
        {pull && (pull.pulling > 0 || pull.refreshing) && (
          <div className="pull-indicator" style={{ height: pull.refreshing ? 42 : pull.pulling, opacity: pull.refreshing ? 1 : Math.min(1, pull.pulling / 60) }}>
            <span>{pull.refreshing || pull.pulling > 60 ? t('refreshing') : t('pullToRefresh')}</span>
          </div>
        )}
        {children}
      </main>
    </>
  );
}

interface PagingQuery {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isError?: boolean;
  fetchNextPage: () => unknown;
}

/** Loads the next page when the end of a list comes into view, or falls back to a button when disabled. */
export function PagingControl({ query, label, onBeforeLoad }: {
  query: PagingQuery;
  label?: string;
  onBeforeLoad?: () => void | Promise<void>;
}) {
  const { settings, t } = useSettings();
  const sentinel = useRef<HTMLDivElement | null>(null);
  const busy = useRef(false);
  const beforeLoad = useRef(onBeforeLoad);
  beforeLoad.current = onBeforeLoad;
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = query;

  useEffect(() => {
    if (!settings.autoLoad || !hasNextPage || isError) return;
    const node = sentinel.current;
    if (!node) return;
    const load = async () => {
      if (busy.current || isFetchingNextPage) return;
      busy.current = true;
      try {
        await beforeLoad.current?.();
        await fetchNextPage();
      } finally {
        busy.current = false;
      }
    };
    if (typeof IntersectionObserver === 'undefined') {
      void load();
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void load();
    }, { rootMargin: '240px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [settings.autoLoad, hasNextPage, isFetchingNextPage, isError, fetchNextPage]);

  if (!hasNextPage) return null;
  if (!settings.autoLoad || isError) {
    return (
      <button type="button" className="secondary-button" disabled={isFetchingNextPage}
        onClick={() => void (async () => {
          await beforeLoad.current?.();
          await fetchNextPage();
        })()}>
        {isFetchingNextPage ? t('loading') : isError ? t('loadAgain') : label ?? t('loadMore')}
      </button>
    );
  }
  return (
    <div ref={sentinel} className="paging-sentinel" role="status">
      {isFetchingNextPage ? t('loading') : ''}
    </div>
  );
}

export function Avatar({ author, large = false }: { author: Author; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const url = avatarUrl(author, large);
  if (!url || failed) {
    return <span className="avatar" aria-hidden="true">{author.nickname.slice(0, 1) || '·'}</span>;
  }
  return <img className="avatar" src={url} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

export function AuthorLine({ author, time, suffix }: { author: Author; time?: number | null; suffix?: ReactNode }) {
  const { settings, t } = useSettings();
  const name = author.anonymous ? t('anonymous') : author.nickname || t('anonymous');
  const content = (
    <>
      <Avatar author={author} />
      <span>{name}</span>
      {author.platform && <span className="pill" title="Stips">✓</span>}
      {time !== undefined && <span>· {formatAgo(time ?? null, Date.now(), settings.lang, settings.countSeconds)}</span>}
      {suffix}
    </>
  );
  return author.userId !== null
    ? <Link className="author" to={`/user/${author.userId}`} onClick={(e) => e.stopPropagation()}>{content}</Link>
    : <span className="author">{content}</span>;
}

export function CoverImage({ question, large = false, onOpen }: { question: Question; large?: boolean; onOpen?: () => void }) {
  const [failed, setFailed] = useState(false);
  if (!question.cover || failed) return null;
  const img = (
    <img
      className={large ? 'hero-cover' : 'cover'}
      src={coverUrl(question.cover, large ? 'large' : 'thumbnail')}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
  return onOpen ? <button type="button" className="cover-button" aria-label={question.title || 'Cover'} onClick={onOpen}>{img}</button> : img;
}

export function QuestionCard({ question }: { question: Question }) {
  const { settings, t } = useSettings();
  return (
    <Link className="card question-card interactive" to={`/question/${question.id}`}>
      <CoverImage question={question} />
      <h2>{question.title || t('noQuestions')}</h2>
      {question.body && <p>{question.body.slice(0, 220)}</p>}
      <div className="meta">
        <AuthorLine author={question.author} time={question.postedAt} />
        <span>💬 {question.answerCount}</span>
        {question.pinCount > 0 && <span>📌 {question.pinCount}</span>}
        {question.userPinned && <span className="pill">📌</span>}
      </div>
      <div className="meta">
        {question.topics.filter((topic) => topic.trim()).map((topic) => (
          <Link key={topic} className="tag" to={`/topic/${encodeURIComponent(topic)}`} onClick={(e) => e.stopPropagation()}>
            #{topic}
          </Link>
        ))}
        <span>{formatAgo(question.postedAt, Date.now(), settings.lang, settings.countSeconds)}</span>
      </div>
    </Link>
  );
}

export function AnswerCard({ answer, highlight, onVote, onFlower, onEdit, onReply, onJump, onReport, onHide, onHideUser, onHistory, onCopy, onShare, onDelete, onDetach }: {
  answer: Answer;
  highlight?: boolean;
  onVote?: (value: number) => void;
  onFlower?: () => void;
  onEdit?: () => void;
  onReply?: () => void;
  onJump?: (depth: number) => void;
  onReport?: () => void;
  onHide?: () => void;
  onHideUser?: () => void;
  onHistory?: () => void;
  onCopy?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
  onDetach?: () => void;
}) {
  const { t } = useSettings();
  const depth = replyDepth(answer.text);
  const [menu, setMenu] = useState(false);
  return (
    <article id={`answer-${answer.id}`} className={`card answer${highlight ? ' reply-target' : ''}`}>
      <div className="meta">
        <AuthorLine author={answer.author} time={answer.postedAt} />
        {answer.byAsker && <span className="pill">{t('asker')}</span>}
        {answer.isOwner && <span className="pill">{t('you')}</span>}
        {answer.edited && <span>{t('edited')}</span>}
        {(onReport || onHide || onHideUser || onHistory || onCopy || onShare || onDelete || onDetach) && (
          <button type="button" className="icon-button" aria-label={t("menu")} style={{ marginInlineStart: 'auto' }} onClick={() => setMenu((v) => !v)}>⋮</button>
        )}
      </div>
      {menu && (
        <div className="chips" style={{ marginBlockEnd: 8 }}>
          {onCopy && <button type="button" className="chip" onClick={() => { onCopy(); setMenu(false); }}>{t('copy')}</button>}
          {onShare && <button type="button" className="chip" onClick={() => { onShare(); setMenu(false); }}>{t('share')}</button>}
          {answer.edited && onHistory && <button type="button" className="chip" onClick={() => { onHistory(); setMenu(false); }}>{t('history')}</button>}
          {onReport && <button type="button" className="chip" onClick={() => { onReport(); setMenu(false); }}>{t('report')}</button>}
          {onHide && <button type="button" className="chip" onClick={() => { onHide(); setMenu(false); }}>{t('hide')}</button>}
          {onHideUser && <button type="button" className="chip" onClick={() => { onHideUser(); setMenu(false); }}>{t('hideUser')}</button>}
          {onDetach && <button type="button" className="chip" onClick={() => { onDetach(); setMenu(false); }}>{t('detach')}</button>}
          {onDelete && <button type="button" className="chip" onClick={() => { onDelete(); setMenu(false); }}>{t('delete')}</button>}
        </div>
      )}
      {depth !== null && onJump && (
        <button type="button" className="ref-line chip" onClick={() => onJump(depth)}>
          ↥ {t('replyTo')} {depth}
        </button>
      )}
      <p className="rich-text">{linkifyText(answer.text).map((part, i) => {
        if (part.type !== 'link') return <span key={i}>{part.value}</span>;
        const href = sanitizeHref(part.value);
        return href ? <a key={i} href={href} target="_blank" rel="noreferrer noopener">{part.value}</a> : <span key={i}>{part.value}</span>;
      })}</p>
      {answer.links.map((link) => (
        <a key={link.url} href={link.url} target="_blank" rel="noreferrer noopener">🔗 {link.title || link.url}</a>
      ))}
      <div className="answer-actions">
        <span className={`score ${answer.score < 0 ? 'negative' : ''}`}>{answer.score > 0 ? `+${answer.score}` : answer.score}</span>
        {onVote && <>
          <button type="button" className="chip" aria-label={t('upvote')} aria-pressed={answer.userVote === 1} onClick={() => onVote(answer.userVote === 1 ? 0 : 1)}>▲</button>
          <button type="button" className="chip" aria-label={t('downvote')} aria-pressed={answer.userVote === -1} onClick={() => onVote(answer.userVote === -1 ? 0 : -1)}>▼</button>
        </>}
        {onFlower && !answer.flowered && <button type="button" className="chip" onClick={onFlower}>🌷 {t('flower')}</button>}
        {onReply && <button type="button" className="chip" onClick={onReply}>↩ {t('reply')}</button>}
        {onEdit && <button type="button" className="chip" onClick={onEdit}>✎ {t('edit')}</button>}
      </div>
    </article>
  );
}

export function LoadingState() {
  const { t } = useSettings();
  return <div className="loading" role="status">{t('loading')}</div>;
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return <div className="state"><span className="glyph" aria-hidden="true">✧</span><strong>{title}</strong>{hint && <span>{hint}</span>}</div>;
}

export function ErrorState({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  const { t } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const auth = error instanceof ApiError && error.isAuth();
  return (
    <div className="state" role="alert">
      <span className="glyph" aria-hidden="true">!</span>
      <strong>{auth ? t('sessionExpired') : t('errorTitle')}</strong>
      <span>{auth ? '' : t('errorHint')}</span>
      {auth ? (
        <button type="button" className="secondary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signInAgain')}</button>
      ) : onRetry ? (
        <button type="button" className="secondary-button" onClick={onRetry}>{t('retry')}</button>
      ) : null}
    </div>
  );
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const focusable = () => Array.from(ref.current?.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])') ?? []).filter((el) => !el.hasAttribute('disabled'));
    focusable()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const items = focusable(); if (!items.length) return;
      const first = items[0]; const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = oldOverflow; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="lightbox" role="presentation" onClick={onClose}>
      <div className="card dialog-card" role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function SessionExpiredBanner() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <div className="notice" role="status">
      <span>{t('sessionExpired')}</span>
      <div className="answer-actions">
        <button type="button" className="primary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signInAgain')}</button>
        <button type="button" className="secondary-button" onClick={() => session.ackExpired()}>{t('cancel')}</button>
      </div>
    </div>
  );
}

export function Chips({ options, value, onChange }: {
  options: { value: string; label: string }[]; value: string; onChange: (value: string) => void;
}) {
  return (
    <div className="chips" role="group">
      {options.map((option) => (
        <button key={option.value} type="button" className="chip" aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </div>
  );
}

export function useNow(intervalMs = 30_000): number {
  const [value, setValue] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setValue(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return value;
}
