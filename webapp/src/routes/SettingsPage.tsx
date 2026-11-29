import { useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { session } from '../api/session';
import { useSettings, type Motion, type ThemeMode } from '../state/settings';
import type { Lang } from '../domain/time';
import { Page } from '../components/ui';

const ACCENTS = ['#6750A4', '#0061A4', '#006A6A', '#386A20', '#8B5000', '#9C4146', '#B4236C', '#0038B8'];

export function SettingsPage() {
  const { settings, set, t } = useSettings();
  const navigate = useNavigate();
  const state = useSyncExternalStore(session.subscribe, session.getState);

  return (
    <Page title={t('settings')} back>
      <h2 className="section-title">{t('appearance')}</h2>
      <div className="settings-group">
        <label className="settings-row">
          <span>{t('language')}<small>עברית · English</small></span>
          <select value={settings.lang} onChange={(e) => set({ lang: e.target.value as Lang })}>
            <option value="he">עברית</option><option value="en">English</option>
          </select>
        </label>
        <label className="settings-row">
          <span>{t('theme')}</span>
          <select value={settings.theme} onChange={(e) => set({ theme: e.target.value as ThemeMode })}>
            <option value="system">{t('system')}</option>
            <option value="light">{t('light')}</option>
            <option value="dark">{t('dark')}</option>
          </select>
        </label>
        <label className="settings-row">
          <span>{t('pureBlack')}<small>{t('dark')}</small></span>
          <input type="checkbox" checked={settings.pureBlack} onChange={(e) => set({ pureBlack: e.target.checked })} />
        </label>
        <label className="settings-row">
          <span>{t('animations')}</span>
          <select value={settings.motion} onChange={(e) => set({ motion: e.target.value as Motion })}>
            <option value="less">{t('less')}</option>
            <option value="full">{t('full')}</option>
            <option value="none">{t('none')}</option>
          </select>
        </label>
        <label className="settings-row">
          <span>{t('countSeconds')}</span>
          <input type="checkbox" checked={settings.countSeconds} onChange={(e) => set({ countSeconds: e.target.checked })} />
        </label>
        <label className="settings-row">
          <span>{t('startTab')}</span>
          <select value={settings.startTab} onChange={(e) => set({ startTab: e.target.value as typeof settings.startTab })}>
            <option value="home">{t('home')}</option>
            <option value="feeds">{t('feeds')}</option>
            <option value="chats">{t('chats')}</option>
            <option value="profile">{t('profile')}</option>
          </select>
        </label>
      </div>

      <h2 className="section-title">{t('browsing')}</h2>
      <div className="settings-group">
        <label className="settings-row">
          <span>{t('autoLoad')}<small>{t('autoLoadHint')}</small></span>
          <input type="checkbox" checked={settings.autoLoad} onChange={(e) => set({ autoLoad: e.target.checked })} />
        </label>
      </div>

      <h2 className="section-title">{t('accent')}</h2>
      <div className="chips">
        {ACCENTS.map((accent) => (
          <button key={accent} type="button" className="chip" aria-label={accent} aria-pressed={settings.accent === accent}
            style={{ background: accent, color: '#fff', inlineSize: 48, blockSize: 48, borderRadius: 24, border: 0 }}
            onClick={() => set({ accent })} />
        ))}
      </div>

      <h2 className="section-title">{t('privacy')}</h2>
      <div className="settings-group">
        <label className="settings-row">
          <span>{t('demo')}<small>{t('demoHint')}</small></span>
          <input type="checkbox" checked={settings.demo} onChange={(e) => set({ demo: e.target.checked })} />
        </label>
      </div>
      <p className="notice">{t('relayHint')}</p>

      <h2 className="section-title">{t('about')}</h2>
      <p className="notice">{t('unofficial')} · Stips+ Web 0.1</p>
      {state.signedIn && (
        <button type="button" className="secondary-button" onClick={() => { void session.signOut(); navigate('/'); }}>
          {t('signOut')}
        </button>
      )}
    </Page>
  );
}
