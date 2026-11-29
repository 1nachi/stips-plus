import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { askQuestion, galleryPhotos, suggestedTags } from '../api/repository';
import { session } from '../api/session';
import { useSyncExternalStore } from 'react';
import { useSettings } from '../state/settings';
import { Chips, LoadingState, Page } from '../components/ui';
import { stripEmojis } from '../domain/text';
import { hasRepeatedLetters } from '../domain/answerRules';
import type { Question } from '../domain/models';

export function AskPage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [cover, setCover] = useState<string | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!title.trim()) { setSuggestions([]); return; }
    let live = true;
    void suggestedTags(title).then((result) => { if (live) setSuggestions(result.filter((tag) => !tags.includes(tag)).slice(0, 6)); });
    return () => { live = false; };
  }, [title, tags]);

  useEffect(() => {
    if (step !== 2) return;
    let live = true;
    void galleryPhotos(tags).then((result) => { if (live) setPhotos(result.slice(0, 8)); });
    return () => { live = false; };
  }, [step, tags]);

  if (!state.signedIn) {
    return <Page title={t('ask')} back><div className="state"><span className="glyph">◉</span><strong>{t('signIn')}</strong></div><button className="primary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signIn')}</button></Page>;
  }

  const cleanTag = (tag: string) => stripEmojis(tag).trim().replace(/^#/, '').replace(/\s+/g, ' ').slice(0, 40);
  const addTag = (tag: string) => {
    const clean = cleanTag(tag);
    if (clean && !tags.some((t) => t.toLowerCase() === clean.toLowerCase()) && tags.length < 5) setTags([...tags, clean]);
    setTagInput('');
  };

  const normalizedLink = (() => {
    const t = link.trim();
    if (!t) return null;
    const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`;
    try {
      const u = new URL(withScheme);
      return u.hostname.includes('.') && !withScheme.includes(' ') ? withScheme : null;
    } catch { return null; }
  })();
  const titleClean = stripEmojis(title).trim();
  const bodyClean = stripEmojis(body);
  const titleProblem = !titleClean ? 'empty' : titleClean.length < 10 ? 'short' : titleClean.length > 120 ? 'long' : hasRepeatedLetters(titleClean) ? 'repeated' : null;
  const bodyProblem = bodyClean.length > 2000 ? 'long' : hasRepeatedLetters(bodyClean) ? 'repeated' : null;
  const linkProblem = link.trim() && !normalizedLink ? 'bad' : null;
  const canPost = !titleProblem && !bodyProblem && !linkProblem && !busy;

  const submit = async () => {
    if (!canPost) return;
    setBusy(true);
    setError(false);
    try {
      const id = await askQuestion({
        title: titleClean, body: bodyClean.trim(), tags,
        link: normalizedLink, photoId: cover, anonymous,
        nickname: state.nickname ?? '',
      });
      // A freshly posted question is not always readable through omniobj GET yet. Prime its screen so the
      // author lands on their question immediately; the normal fetch can take over once Stips has it.
      client.setQueryData<Question>(['question', id], {
        id, title: titleClean, body: bodyClean.trim(), topics: tags, postedAt: Date.now(),
        answerCount: 0, pinCount: 0, channelId: 0,
        author: {
          nickname: state.nickname ?? '',
          userId: anonymous ? null : state.userId, photoStamp: null, anonymous,
          online: true, branding: null, highlightName: false, platform: false,
        },
        cover: cover ? { kind: 'stips', photoId: cover } : null,
        link: normalizedLink, userPinned: false,
        canEdit: true, canDelete: true, isOwner: true, canReport: false,
      });
      client.setQueryData(['answers', id], []);
      navigate(`/question/${id}`, { replace: true });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={t('ask')} back>
      <Chips value={String(step)} onChange={(value) => setStep(Number(value))} options={[
        { value: '0', label: `1 · ${t('title')}` },
        { value: '1', label: `2 · ${t('tags')}` },
        { value: '2', label: `3 · ${t('cover')}` },
      ]} />

      {step === 0 && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); if (!titleProblem && !bodyProblem && !linkProblem) setStep(1); }}>
          <div className="field">
            <label htmlFor="ask-title">{t('title')}</label>
            <input id="ask-title" value={title} onChange={(e) => setTitle(stripEmojis(e.target.value).slice(0, 120))} maxLength={120} required />
          </div>
          <div className="field">
            <label htmlFor="ask-body">{t('details')}</label>
            <textarea id="ask-body" value={body} onChange={(e) => setBody(stripEmojis(e.target.value).slice(0, 2000))} maxLength={2000} />
          </div>
          <div className="field">
            <label htmlFor="ask-link">{t('link')} ({t('optional')})</label>
            <input id="ask-link" type="url" value={link} onChange={(e) => setLink(e.target.value)} />
          </div>
          <label className="chip"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} /> {t('anonymous')}</label>
          {titleProblem === 'short' && <div className="notice" role="status">{t('titleTooShort')}</div>}
          {titleProblem === 'long' && <div className="notice" role="status">{t('titleTooLong')}</div>}
          {titleProblem === 'repeated' && <div className="notice" role="status">{t('answerRepeated')}</div>}
          {bodyProblem === 'long' && <div className="notice" role="status">{t('bodyTooLong')}</div>}
          {bodyProblem === 'repeated' && <div className="notice" role="status">{t('answerRepeated')}</div>}
          {linkProblem && <div className="notice" role="status">{t('invalidLink')}</div>}
          <button type="submit" className="primary-button" disabled={!!titleProblem || !!bodyProblem || !!linkProblem}>{t('next')}</button>
        </form>
      )}

      {step === 1 && (
        <div className="form">
          <div className="field">
            <label htmlFor="tag-input">{t('tags')}</label>
            <input id="tag-input" value={tagInput} onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(tagInput); } }} />
          </div>
          <div className="meta">{tags.length}/5</div>
          <button type="button" className="secondary-button" disabled={tags.length >= 5} onClick={() => addTag(tagInput)}>{t('addTag')}</button>
          {suggestions.length > 0 && (
            <div className="chips">
              {suggestions.map((tag) => <button key={tag} type="button" className="chip" onClick={() => addTag(tag)}>+ #{tag}</button>)}
            </div>
          )}
          <div className="chips">{tags.map((tag) => (
            <button key={tag} type="button" className="chip" aria-pressed="true" onClick={() => setTags(tags.filter((t) => t !== tag))}>#{tag} ✕</button>
          ))}</div>
          <div className="answer-actions">
            <button type="button" className="secondary-button" onClick={() => setStep(0)}>{t('back')}</button>
            <button type="button" className="primary-button" disabled={tags.length === 0} onClick={() => setStep(2)}>{t('next')}</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="form">
          <div className="chips">
            <button type="button" className="chip" aria-pressed={cover === null} onClick={() => setCover(null)}>{t('noCover')}</button>
            {photos.map((id) => (
              <button key={id} type="button" className="chip" aria-pressed={cover === id} onClick={() => setCover(id)}>
                <img src={`https://cdn.stips.co.il/photos/s/${id}.jpg`} alt="" width={32} height={32} />
              </button>
            ))}
          </div>
          {busy && <LoadingState />}
          {error && <div className="notice" role="alert">{t('errorTitle')}</div>}
          <div className="answer-actions">
            <button type="button" className="secondary-button" onClick={() => setStep(1)}>{t('back')}</button>
            <button type="button" className="primary-button" disabled={busy} onClick={() => void submit()}>{busy ? t('posting') : t('post')}</button>
          </div>
        </div>
      )}
    </Page>
  );
}
