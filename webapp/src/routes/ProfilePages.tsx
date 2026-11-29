import { useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteThanks, profileChart, profilePage, thanksWall, updateBio, userProfile, userQuestions, writeThanks } from '../api/repository';
import { session } from '../api/session';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { AuthorLine, Avatar, Chips, EmptyState, ErrorState, LoadingState, Page, QuestionCard } from '../components/ui';
import { linkifyText, sanitizeHref } from '../domain/text';

function Credibility({ points }: { points: number }) {
  const { t } = useSettings();
  const level = points >= 1000 ? 'Excellent' : points >= 100 ? 'Very good' : points >= 30 ? 'Good' : 'Getting started';
  return (
    <div className="card">
      <div className="meta"><strong>{t('credibility')}</strong><span>{points} {t('points')}</span></div>
      <p>{level}</p>
    </div>
  );
}

type ActivityKind = 'asked' | 'ansed' | 'pinned';
type ChartKind = 'ans' | 'ask' | 'flowers';

function ProfileBody({ userId, own = false }: { userId: number; own?: boolean }) {
  const { t } = useSettings();
  const client = useQueryClient();
  const [activity, setActivity] = useState<ActivityKind>('asked');
  const [chartKind, setChartKind] = useState<ChartKind>('ans');
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState('');
  const [thanksText, setThanksText] = useState('');
  const profile = useQuery({ queryKey: ['profile', userId], queryFn: () => userProfile(userId) });
  const page = useQuery({ queryKey: ['profile-page', userId], queryFn: () => profilePage(userId) });
  const list = useQuery({ queryKey: ['user-questions', userId, activity], queryFn: () => userQuestions(userId, activity) });
  const chart = useQuery({ queryKey: ['chart', userId, chartKind], queryFn: () => profileChart(userId, chartKind) });
  const thanks = useQuery({ queryKey: ['thanks', userId], queryFn: () => thanksWall(userId, 1) });
  const writeThanksMutation = useMutation({
    mutationFn: (text: string) => writeThanks(userId, text),
    onSuccess: () => { setThanksText(''); void thanks.refetch(); },
  });
  const deleteThanksMutation = useMutation({
    mutationFn: (id: number) => deleteThanks(id),
    onSuccess: () => { void thanks.refetch(); },
  });
  const bioMutation = useMutation({
    mutationFn: (text: string) => updateBio(text),
    onSuccess: async (_v, text) => {
      setEditingBio(false);
      client.setQueryData(['profile-page', userId], (old: any) => old ? { ...old, bio: text } : old);
      await client.invalidateQueries({ queryKey: ['profile-page', userId] });
    },
  });

  if (profile.isPending || page.isPending) return <LoadingState />;
  if (profile.isError || page.isError || !profile.data || !page.data) {
    return <ErrorState error={profile.error ?? page.error} onRetry={() => { void profile.refetch(); void page.refetch(); }} />;
  }
  const user = profile.data;
  const info = page.data;
  const avatar: Parameters<typeof Avatar>[0]['author'] = {
    nickname: user.nickname, userId: user.userId, photoStamp: user.photoStamp, anonymous: false,
    online: user.online, branding: user.branding, highlightName: user.highlightName, platform: user.platform,
  };

  return (
    <>
      <div className="card">
        <div className="author"><Avatar author={avatar} large /><h2>{user.nickname}</h2>{user.online && <span className="pill">{t('online')}</span>}</div>
        {editingBio ? (
          <form className="form" onSubmit={(e) => { e.preventDefault(); bioMutation.mutate(bioDraft.trim()); }}>
            <textarea aria-label={t('bio')} value={bioDraft} onChange={(e) => setBioDraft(e.target.value)} />
            <div className="answer-actions">
              <button className="primary-button" type="submit" disabled={bioMutation.isPending}>{t('save')}</button>
              <button className="secondary-button" type="button" onClick={() => setEditingBio(false)}>{t('cancel')}</button>
            </div>
            {bioMutation.isError && <ErrorState error={bioMutation.error} />}
          </form>
        ) : (
          <>
            {info.bio ? <p>{info.bio}</p> : own && info.bioEditable && <p>{t('bioHint')}</p>}
            {own && info.bioEditable && <button type="button" className="chip" onClick={() => { setBioDraft(info.bio ?? ''); setEditingBio(true); }}>{t('editBio')}</button>}
          </>
        )}
        <div className="meta">
          {!info.hideStats && <span>💬 {info.answers} {t('answers')}</span>}
          {!info.hideStats && <span>❓ {info.questions} {t('questions')}</span>}
          <span>🌷 {info.flowers} {t('flowers')}</span>
          {!info.hideAge && info.age !== null && <span>{info.age}</span>}
        </div>
        {info.activeSince && <div className="meta">{t('memberSince')} {info.activeSince}</div>}
        <div className="chips">
          {info.badges.map((badge) => <span key={badge} className="pill">{badge}</span>)}
          {info.customBadges.map((badge) => <span key={`c-${badge}`} className="pill">{badge}</span>)}
        </div>
      </div>
      <Credibility points={user.points} />

      <h2 className="section-title">{t('chart')}</h2>
      <Chips value={chartKind} onChange={(v) => setChartKind(v as ChartKind)} options={[
        { value: 'ans', label: t('chartAnswers') },
        { value: 'ask', label: t('chartQuestions') },
        { value: 'flowers', label: t('chartFlowers') },
      ]} />
      {chart.isPending && <LoadingState />}
      {chart.isError && <ErrorState error={chart.error} onRetry={() => void chart.refetch()} />}
      {!chart.isPending && !chart.isError && (chart.data?.length ? (
        <div className="card" aria-label={t('chart')}>
          <div className="chart-list">
            {chart.data.slice(-12).map((point) => (
              <div key={`${point.time}-${point.count}`} className="chart-row">
                <span className="meta">{new Date(point.time).toLocaleDateString()}</span>
                <div className="chart-bar-wrap"><div className="chart-bar" style={{ width: `${Math.min(100, Math.max(6, (point.count / Math.max(1, ...chart.data!.map((p) => p.count))) * 100))}%` }} /></div>
                <strong>{point.count}</strong>
              </div>
            ))}
          </div>
        </div>
      ) : <EmptyState title={t('chart')} hint={t('noChart')} />)}

      <h2 className="section-title">{t('questions')}</h2>
      <Chips value={activity} onChange={(v) => setActivity(v as ActivityKind)} options={[
        { value: 'asked', label: t('questions') },
        { value: 'ansed', label: t('answers') },
        { value: 'pinned', label: t('pins') },
      ]} />
      {list.isPending && <LoadingState />}
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {!list.isPending && !list.isError && (list.data?.length ? list.data.map((q) => <QuestionCard key={q.id} question={q} />)
        : <EmptyState title={t('noQuestions')} hint={own ? t('noQuestionsHint') : undefined} />)}

      <h2 className="section-title">{t('thanks')}</h2>
      {!own && session.getState().signedIn && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); const text = thanksText.trim(); if (text) writeThanksMutation.mutate(text); }}>
          <div className="field"><label htmlFor={`thanks-${userId}`}>{t('writeThanks')}</label><textarea id={`thanks-${userId}`} value={thanksText} onChange={(e) => setThanksText(e.target.value)} placeholder={t('thanksPlaceholder')} maxLength={500} /></div>
          <button className="secondary-button" type="submit" disabled={!thanksText.trim() || writeThanksMutation.isPending}>{t('send')}</button>
        </form>
      )}
      {thanks.isPending && <LoadingState />}
      {thanks.isError && <ErrorState error={thanks.error} onRetry={() => void thanks.refetch()} />}
      {!thanks.isPending && !thanks.isError && (thanks.data?.length ? thanks.data.map((m) => (
        <div key={m.id} className="card">
          <div className="meta">
            <AuthorLine author={m.author} time={m.time} />
            {m.canDelete && <button type="button" className="chip" style={{ marginInlineStart: 'auto' }} disabled={deleteThanksMutation.isPending} onClick={() => { if (window.confirm(t('confirmDelete'))) deleteThanksMutation.mutate(m.id); }}>{t('delete')}</button>}
          </div>
          <p className="rich-text">{linkifyText(m.text).map((part, i) => {
            if (part.type !== 'link') return <span key={i}>{part.value}</span>;
            const href = sanitizeHref(part.value);
            return href ? <a key={i} href={href} target="_blank" rel="noreferrer noopener">{part.value}</a> : <span key={i}>{part.value}</span>;
          })}</p>
        </div>
      )) : <EmptyState title={t('thanks')} hint={t('noThanks')} />)}
    </>
  );
}

export function ProfilePage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const state = useSyncExternalStore(session.subscribe, session.getState);

  const pull = usePullToRefresh(async () => { if (state.userId) await Promise.all([client.invalidateQueries({ queryKey: ['profile', state.userId] }), client.invalidateQueries({ queryKey: ['profile-page', state.userId] }), client.invalidateQueries({ queryKey: ['thanks', state.userId] })]); });
  return (
    <Page title={t('profile')} pull={state.signedIn ? pull : undefined} actions={
      <button type="button" className="icon-button" aria-label={t('settings')} onClick={() => navigate('/settings')}>⚙</button>
    }>
      {state.signedIn && state.userId !== null ? (
        <>
          <ProfileBody userId={state.userId} own />
          <div className="settings-group">
            <Link className="settings-row" to="/mylist/asked">{t('questions')} →</Link>
            <Link className="settings-row" to="/mylist/ansed">{t('answers')} →</Link>
            <Link className="settings-row" to="/mylist/pinned">{t('pins')} →</Link>
          </div>
          <button type="button" className="secondary-button" onClick={() => void session.signOut()}>{t('signOut')}</button>
        </>
      ) : (
        <>
          <div className="state"><span className="glyph">◉</span><strong>{t('welcome')}</strong><span>{t('intro')}</span></div>
          <button type="button" className="primary-button" onClick={() => navigate('/signin', { state: { from: location.pathname + location.search + location.hash } })}>{t('signIn')}</button>
          <button type="button" className="secondary-button" onClick={() => navigate('/settings')}>{t('settings')}</button>
        </>
      )}
    </Page>
  );
}

export function UserProfilePage() {
  const { id } = useParams();
  const { t } = useSettings();
  const userId = Number(id);
  return <Page title={t('profile')} back>
    {Number.isFinite(userId) ? <ProfileBody userId={userId} /> : <ErrorState error={new Error('Invalid profile')} />}
  </Page>;
}
