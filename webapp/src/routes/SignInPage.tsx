import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { session } from '../api/session';
import { useSettings } from '../state/settings';
import { Page } from '../components/ui';

export function SignInPage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(false);
    try {
      await session.signIn(email, password);
      if (from && from.startsWith('/')) navigate(from, { replace: true });
      else navigate(-1);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={t('signIn')} back>
      <div className="card">
        <h2>{t('welcome')}</h2>
        <p>{t('intro')}</p>
      </div>
      <form className="form" onSubmit={(event) => void submit(event)}>
        <div className="field">
          <label htmlFor="email">{t('email')}</label>
          <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="password">{t('password')}</label>
          <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <button type="submit" className="primary-button" disabled={busy}>{busy ? t('signingIn') : t('signIn')}</button>
        {error && <div className="notice" role="alert">{t('errorTitle')}</div>}
      </form>
      <button type="button" className="secondary-button" onClick={() => navigate(-1)}>{t('guest')}</button>
      <p className="notice">{t('relayHint')} {t('unofficial')}</p>
    </Page>
  );
}
