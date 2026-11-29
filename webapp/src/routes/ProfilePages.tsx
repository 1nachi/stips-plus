import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteThanks, floweredAnswers, profileChart, profilePage, thanksWall, updateBio, userProfile, writeThanks,
} from '../api/repository';
import { session } from '../api/session';
import { useSettings } from '../state/settings';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { AuthorLine, Avatar, Chips, Dialog, EmptyState, ErrorState, LoadingState, Page } from '../components/ui';
import { fullPhotoUrl, type Author } from '../domain/models';
import { nextPageParam, uniqueById } from '../domain/paging';
import { badgeLabel, memberForText, parseBio } from '../domain/profile';
import { linkifyText, sanitizeHref } from '../domain/text';
import { translate } from '../i18n/strings';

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

function RichText({ value }: { value: string }): ReactNode {
  return linkifyText(value).map((part, index) => {
    if (part.type !== 'link') return <span key={index}>{part.value}</span>;
    const href = sanitizeHref(part.value);
    return href ? <a key={index} href={href} target="_blank" rel="noreferrer noopener">{part.value}</a>
      : <span key={index}>{part.value}</span>;
  });
}

type ProfileSection = 'thanks' | 'activity';
type ChartKind = 'ans' | 'ask' | 'flowers';

function ProfileBody({ userId, own = false }: { userId: number; own?: boolean }) {
  const { t, settings } = useSettings();
  const navigate = useNavigate();
  const client = useQueryClient();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [section, setSection] = useState<ProfileSection>('thanks');
  const [chartKind, setChartKind] = useState<ChartKind>('ans');
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState('');
  const [thanksText, setThanksText] = useState('');
  const [photoOpen, setPhotoOpen] = useState(false);

  const profile = useQuery({ queryKey: ['profile', userId], queryFn: () => userProfile(userId) });
  const page = useQuery({ queryKey: ['profile-page', userId], queryFn: () => profilePage(userId) });
  const thanks = useInfiniteQuery({
    queryKey: ['thanks', userId],
    queryFn: ({ pageParam }) => thanksWall(userId, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, all, pageParam) => nextPageParam(last, all, pageParam, 1),
  });
  const chart = useQuery({
    queryKey: ['chart', userId, chartKind],
    queryFn: () => profileChart(userId, chartKind),
    enabled: section === 'activity',
  });
  const flowers = useInfiniteQuery({
    queryKey: ['profile-flowers', userId],
    queryFn: ({ pageParam }) => floweredAnswers(userId, pageParam),
    enabled: section === 'activity' && chartKind === 'flowers',
    initialPageParam: 1,
    getNextPageParam: (last, all, pageParam) => nextPageParam(last, all, pageParam, 1),
  });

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
    onSuccess: async (_value, text) => {
      setEditingBio(false);
      client.setQueryData(['profile-page', userId], (old: any) => old ? { ...old, bio: text || null } : old);
      await client.invalidateQueries({ queryKey: ['profile-page', userId] });
    },
  });

  if (profile.isPending || page.isPending) return <LoadingState />;
  if (profile.isError || page.isError || !profile.data || !page.data) {
    return <ErrorState error={profile.error ?? page.error} onRetry={() => { void profile.refetch(); void page.refetch(); }} />;
  }

  const user = profile.data;
  const info = page.data;
  const avatar: Author = {
    nickname: user.nickname, userId: user.userId, photoStamp: user.photoStamp, anonymous: false,
    online: user.online, branding: user.branding, highlightName: user.highlightName, platform: user.platform,
  };
  const photo = fullPhotoUrl(avatar);
  const bio = info.bio ? parseBio(info.bio) : null;
  const infoLabels = [
    ...info.badges.map((code) => badgeLabel(code, user.female, settings.lang)),
    ...info.customBadges,
    user.platform ? t('verifiedStips') : user.branding ? t('verifiedOrganization') : null,
    user.online && !own ? translate(settings.lang, user.female ? 'onlineNowFemale' : 'onlineNow') : null,
    !info.hideAge && info.age !== null
      ? translate(settings.lang, user.female ? 'ageFemale' : 'ageMale').replace('%1$d', String(info.age))
      : null,
    memberForText(info.activeSince, settings.lang),
  ].filter((label): label is string => !!label?.trim());

  function showChart(kind: ChartKind) {
    setChartKind(kind);
    setSection('activity');
  }

  const thanksItems = uniqueById(thanks.data?.pages.flat() ?? []);
  const flowerItems = uniqueById(flowers.data?.pages.flat() ?? []);

  return (
    <>
      <div className="card profile-header">
        {user.background.length >= 2 && (
          <div className="profile-band" style={{ backgroundImage: `linear-gradient(135deg, ${user.background.join(', ')})` }} />
        )}
        <div className="profile-avatar-row">
          {photo ? (
            <button type="button" className="avatar-button" aria-label={t('viewPhoto')} onClick={() => setPhotoOpen(true)}>
              <Avatar author={avatar} large />
            </button>
          ) : <Avatar author={avatar} large />}
          {!info.hideStats && (
            <div className="profile-stats">
              <button type="button" className="profile-stat" onClick={() => showChart('ask')}>
                <strong>{info.questions}</strong><span>{t('questions')}</span>
              </button>
              <button type="button" className="profile-stat" onClick={() => showChart('ans')}>
                <strong>{info.answers}</strong><span>{t('answers')}</span>
              </button>
              <button type="button" className="profile-stat" onClick={() => showChart('flowers')}>
                <strong>{info.flowers}</strong><span>{t('flowers')}</span>
              </button>
            </div>
          )}
        </div>
        <h2 className="profile-name">{user.nickname}</h2>
        {infoLabels.length > 0 && (
          <div className="chips profile-info">
            {infoLabels.map((label) => <span key={label} className="pill">{label}</span>)}
          </div>
        )}
        {editingBio ? (
          <form className="form" onSubmit={(event) => { event.preventDefault(); bioMutation.mutate(bioDraft.trim()); }}>
            <textarea aria-label={t('bio')} value={bioDraft} onChange={(event) => setBioDraft(event.target.value)} />
            <div className="answer-actions">
              <button className="primary-button" type="submit" disabled={bioMutation.isPending}>{t('save')}</button>
              <button className="secondary-button" type="button" onClick={() => setEditingBio(false)}>{t('cancel')}</button>
            </div>
            {bioMutation.isError && <ErrorState error={bioMutation.error} />}
          </form>
        ) : bio ? (
          <div className="bio-block">
            {bio.text && <p className="rich-text"><RichText value={bio.text} /></p>}
            {bio.quote && <p className="bio-quote">~ {bio.quote} ~</p>}
          </div>
        ) : null}
        <div className="answer-actions">
          {!own && state.signedIn && (
            <button type="button" className="primary-button"
              onClick={() => navigate(`/conversation/${userId}?name=${encodeURIComponent(user.nickname)}`)}>
              💬 {t('message')}
            </button>
          )}
          {own && info.bioEditable && (
            <button type="button" className="secondary-button"
              onClick={() => { setBioDraft(info.bio ?? ''); setEditingBio(true); }}>
              ✎ {info.bio ? t('editBio') : t('bioHint')}
            </button>
          )}
        </div>
      </div>

      {photoOpen && photo && (
        <Dialog title={t('viewPhoto')} onClose={() => setPhotoOpen(false)}>
          <img className="dialog-image" src={photo} alt={user.nickname} />
          <button type="button" className="icon-button lightbox-close" aria-label={t('close')} onClick={() => setPhotoOpen(false)}>✕</button>
        </Dialog>
      )}

      <Credibility points={user.points} />

      {own && (
        <div className="settings-group">
          <Link className="settings-row" to="/mylist/pinned">{t('pins')} →</Link>
          <Link className="settings-row" to="/mylist/asked">{t('questions')} →</Link>
          <Link className="settings-row" to="/mylist/ansed">{t('answers')} →</Link>
        </div>
      )}

      <div className="profile-tabs" role="tablist" aria-label={t('profile')}>
        <button type="button" role="tab" aria-selected={section === 'thanks'} onClick={() => setSection('thanks')}>{t('thanks')}</button>
        <button type="button" role="tab" aria-selected={section === 'activity'} onClick={() => setSection('activity')}>{t('activity')}</button>
      </div>

      {section === 'thanks' && (
        <>
          {!own && state.signedIn && (
            <form className="form" onSubmit={(event) => { event.preventDefault(); const text = thanksText.trim(); if (text) writeThanksMutation.mutate(text); }}>
              <div className="field">
                <label htmlFor={`thanks-${userId}`}>{t('writeThanks')}</label>
                <textarea id={`thanks-${userId}`} value={thanksText}
                  onChange={(event) => setThanksText(event.target.value)} placeholder={t('thanksPlaceholder')} maxLength={500} />
              </div>
              <button className="secondary-button" type="submit"
                disabled={!thanksText.trim() || writeThanksMutation.isPending}>{t('send')}</button>
              {writeThanksMutation.isError && <ErrorState error={writeThanksMutation.error} />}
            </form>
          )}
          {thanks.isPending && <LoadingState />}
          {thanks.isError && <ErrorState error={thanks.error} onRetry={() => void thanks.refetch()} />}
          {!thanks.isPending && !thanks.isError && (thanksItems.length ? thanksItems.map((message) => (
            <div key={message.id} className="card">
              <div className="meta">
                <AuthorLine author={message.author} time={message.time} />
                {message.canDelete && (
                  <button type="button" className="chip" style={{ marginInlineStart: 'auto' }}
                    disabled={deleteThanksMutation.isPending}
                    onClick={() => { if (window.confirm(t('confirmDelete'))) deleteThanksMutation.mutate(message.id); }}>
                    {t('delete')}
                  </button>
                )}
              </div>
              <p className="rich-text"><RichText value={message.text} /></p>
            </div>
          )) : <EmptyState title={t('thanks')} hint={t('noThanks')} />)}
          {thanks.hasNextPage && (
            <button type="button" className="secondary-button" onClick={() => void thanks.fetchNextPage()}>
              {thanks.isFetchingNextPage ? t('loading') : t('loadMore')}
            </button>
          )}
        </>
      )}

      {section === 'activity' && (
        <>
          <Chips value={chartKind} onChange={(value) => setChartKind(value as ChartKind)} options={[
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
                    <span className="meta">{new Date(point.time).toLocaleDateString(settings.lang === 'he' ? 'he-IL' : 'en-US')}</span>
                    <div className="chart-bar-wrap">
                      <div className="chart-bar" style={{ width: `${Math.min(100, Math.max(6, (point.count / Math.max(1, ...chart.data!.map((p) => p.count))) * 100))}%` }} />
                    </div>
                    <strong>{point.count}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : <EmptyState title={t('chart')} hint={t('noChart')} />)}
          {chartKind === 'flowers' && (
            <>
              <h3 className="section-title">{t('floweredAnswers')}</h3>
              {flowers.isPending && <LoadingState />}
              {flowers.isError && <ErrorState error={flowers.error} onRetry={() => void flowers.refetch()} />}
              {!flowers.isPending && !flowers.isError && (flowerItems.length ? flowerItems.map((answer) => (
                <button key={answer.id} type="button" className="card answer-summary"
                  onClick={() => navigate(`/question/${answer.questionId}`)}>
                  <strong>{answer.parentTitle || t('questions')}</strong>
                  <p>{answer.text.slice(0, 180)}</p>
                  <div className="meta">
                    <Avatar author={answer.author} />
                    <span>{answer.author.nickname || t('anonymous')}</span>
                    <span>🌷 {answer.score}</span>
                  </div>
                </button>
              )) : <EmptyState title={t('floweredAnswers')} hint={t('noFlowers')} />)}
              {flowers.hasNextPage && (
                <button type="button" className="secondary-button" onClick={() => void flowers.fetchNextPage()}>
                  {flowers.isFetchingNextPage ? t('loading') : t('loadMore')}
                </button>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

export function ProfilePage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const pull = usePullToRefresh(async () => {
    if (state.userId === null) return;
    await Promise.all([
      client.invalidateQueries({ queryKey: ['profile', state.userId] }),
      client.invalidateQueries({ queryKey: ['profile-page', state.userId] }),
      client.invalidateQueries({ queryKey: ['thanks', state.userId] }),
      client.invalidateQueries({ queryKey: ['chart', state.userId] }),
      client.invalidateQueries({ queryKey: ['profile-flowers', state.userId] }),
    ]);
  });

  return (
    <Page title={t('profile')} pull={state.signedIn ? pull : undefined} actions={
      <button type="button" className="icon-button" aria-label={t('settings')} onClick={() => navigate('/settings')}>⚙</button>
    }>
      {state.signedIn && state.userId !== null ? (
        <>
          <ProfileBody userId={state.userId} own />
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
  const client = useQueryClient();
  const userId = Number(id);
  const pull = usePullToRefresh(async () => {
    if (!Number.isFinite(userId)) return;
    await Promise.all([
      client.invalidateQueries({ queryKey: ['profile', userId] }),
      client.invalidateQueries({ queryKey: ['profile-page', userId] }),
      client.invalidateQueries({ queryKey: ['thanks', userId] }),
      client.invalidateQueries({ queryKey: ['chart', userId] }),
      client.invalidateQueries({ queryKey: ['profile-flowers', userId] }),
    ]);
  });
  return (
    <Page title={t('profile')} back pull={pull}>
      {Number.isFinite(userId) ? <ProfileBody userId={userId} /> : <ErrorState error={new Error('Invalid profile')} />}
    </Page>
  );
}
