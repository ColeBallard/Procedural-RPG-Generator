import { useState, type FormEvent } from 'react'

interface Props {
  error: string
  googleEnabled: boolean
  onLogin: (username: string, password: string, remember: boolean) => Promise<boolean>
  onSignup: (username: string, email: string, password: string) => Promise<boolean>
}

function GoogleIcon() {
  return (
    <svg className="google-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.55-5.17 3.55-8.65z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3c-1.08.72-2.47 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.09A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28V6.63H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.37l4-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.27 6.63l4 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  )
}

export function AuthScreen({ error, googleEnabled, onLogin, onSignup }: Props) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      if (mode === 'signin') await onLogin(username, password, remember)
      else await onSignup(username, email, password)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-card">
      <p className="muted">A tabletop chronicle, generated as you play.</p>
      <h2>{mode === 'signin' ? 'Sign In' : 'Create Account'}</h2>
      {googleEnabled && (
        <>
          <a className="google-btn" href="/auth/google/login">
            <GoogleIcon />
            Continue with Google
          </a>
          <p className="auth-divider muted">or use a local account</p>
        </>
      )}
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="username">Username</label>
          <input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        </div>
        {mode === 'signup' && (
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </div>
        )}
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required />
        </div>
        {mode === 'signin' && (
          <label className="muted" style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.8rem' }}>
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Stay signed in
          </label>
        )}
        {error && <div className="error-banner">{error}</div>}
        <button className="gold-btn" type="submit" disabled={busy}>
          {mode === 'signin' ? 'Enter the chronicle' : 'Create account'}
        </button>
      </form>
      <p className="muted" style={{ marginTop: '1rem' }}>
        {mode === 'signin' ? 'No account yet?' : 'Already sworn in?'}{' '}
        <button className="ghost-btn" type="button" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
          {mode === 'signin' ? 'Sign up' : 'Sign in'}
        </button>
      </p>
    </div>
  )
}
