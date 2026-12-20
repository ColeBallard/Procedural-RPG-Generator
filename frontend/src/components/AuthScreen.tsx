import { useState, type FormEvent } from 'react'

interface Props {
  error: string
  onLogin: (username: string, password: string, remember: boolean) => Promise<boolean>
  onSignup: (username: string, email: string, password: string) => Promise<boolean>
}

export function AuthScreen({ error, onLogin, onSignup }: Props) {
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
