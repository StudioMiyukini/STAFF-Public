/*
 * @id     cmscore.pages_login
 * @do     login_page
 * @role   securite
 * @layer  ui
 * @human  client — page de connexion admin, avec deuxième facteur (TOTP) quand il est activé sur le compte.
 */
import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useLogin } from '@/api/hooks';
import { apiPost } from '@/api/client';

export function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'password' | '2fa'>('password');
  const [code, setCode] = useState('');
  const [busy2fa, setBusy2fa] = useState(false);
  const login = useLogin();
  const navigate = useNavigate();

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    login.mutate({ username, password }, {
      onSuccess: (data: any) => {
        if (data?.twoFactorRequired) { setStep('2fa'); return; }
        navigate({ to: "/admin/staff" });
      },
      onError: (err: any) => setError(err?.message || 'Connexion refusée'),
    });
  };

  const onVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null); setBusy2fa(true);
    try {
      await apiPost('/api/auth/2fa/verify', { code: code.trim() });
      navigate({ to: "/admin/staff" });
    } catch (err: any) {
      setError(err?.message || 'Code invalide');
    } finally { setBusy2fa(false); }
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="brand-block"><span className="brand-dot">C</span><strong>CMS</strong></div>
        {step === 'password' ? (
          <>
            <h1>Connexion admin</h1>
            <p>Accédez au back-office.</p>
            <form onSubmit={onSubmit}>
              <div className="field">
                <label htmlFor="username">Adresse e-mail</label>
                <input id="username" type="text" inputMode="email" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} autoFocus />
              </div>
              <div className="field">
                <label htmlFor="password">Mot de passe</label>
                <input id="password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
              </div>
              {error && <p style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 12 }}>{error}</p>}
              <button className="btn" type="submit" disabled={login.isPending} style={{ width: '100%' }}>
                {login.isPending ? 'Connexion…' : 'Se connecter'}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1>Vérification en deux étapes</h1>
            <p>Saisissez le code de votre application d'authentification (ou un code de secours).</p>
            <form onSubmit={onVerify}>
              <div className="field">
                <label htmlFor="code">Code à 6 chiffres</label>
                <input id="code" inputMode="numeric" autoComplete="one-time-code" autoFocus
                  value={code} onChange={e => setCode(e.target.value)} placeholder="123456" />
              </div>
              {error && <p style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 12 }}>{error}</p>}
              <button className="btn" type="submit" disabled={busy2fa} style={{ width: '100%' }}>
                {busy2fa ? 'Vérification…' : 'Valider'}
              </button>
              <button type="button" className="btn ghost" style={{ width: '100%', marginTop: 8 }}
                onClick={() => { setStep('password'); setCode(''); setError(null); }}>
                Retour
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
