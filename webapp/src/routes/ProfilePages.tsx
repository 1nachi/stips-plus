import { useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { profilePage, userProfile, userQuestions } from '../api/repository';
import { session } from '../api/session';
import { useSettings } from '../state/settings';
import { Avatar, EmptyState, ErrorState, LoadingState, Page, QuestionCard } from '../components/ui';

function Credibility({ points }: { points: number }) {
  const { t } = useSettings();
  const level = points >= 1000 ? 'מושלם' : points >= 100 ? 'טוב מאוד' : points >= 30 ? 'טוב' : 'בתחילת הדרך';
  return (
    <div className="card">
      <div className="meta"><strong>{t('credibility')}</strong><span>{points} {t('points')}</span></div>
      <p>{level}</p>
    </div>
  );
}

function ProfileBody({ userId, own = false }: { userId: number; own?: boolean }) {
  const { t } = useSettings();
  const profile = useQuery({ queryKey: ['profile', userId], queryFn: () => userProfile(userId) });
  const page = useQuery({ queryKey: ['profile-page', userId], queryFn: () => profilePage(userId) });
  const list = useQuery({ queryKey: ['user-questions', userId], queryFn: () => userQuestions(userId) });

  if (profile.isPending || page.isPending) return <LoadingState />;
  if (profile.isError || page.isError || !profile.data || !page.data) {
    return <ErrorState onRetry={() => { void profile.refetch(); void page.refetch(); }} />;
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
        <div className="author"><Avatar author={avatar} large /><h2>{user.nickname}</h2></div>
        {info.bio && <p>{info.bio}</p>}
        <div className="meta">
          <span>💬 {info.answers} {t('answers')}</span>
          <span>❓ {info.questions} {t('questions')}</span>
          <span>🌷 {info.flowers} {t('flowers')}</span>
        </div>
        {info.activeSince && <div className="meta">{t('memberSince')} {info.activeSince}</div>}
        {info.customBadges.map((badge) => <span key={badge} className="pill">{badge}</span>)}
      </div>
      <Credibility points={user.points} />
      <h2 className="section-title">{t('questions')}</h2>
      {list.isPending && <LoadingState />}
      {list.data?.length ? list.data.map((q) => <QuestionCard key={q.id} question={q} />)
        : <EmptyState title={t('noQuestions')} hint={own ? t('noQuestionsHint') : undefined} />}
    </>
  );
}

export function ProfilePage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const state = useSyncExternalStore(session.subscribe, session.getState);

  return (
    <Page title={t('profile')} actions={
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
          <button type="button" className="primary-button" onClick={() => navigate('/signin')}>{t('signIn')}</button>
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
    {Number.isFinite(userId) ? <ProfileBody userId={userId} /> : <ErrorState />}
  </Page>;
}
