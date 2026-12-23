import { useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Tabs } from 'radix-ui'
import { Dices, KeyRound, ScrollText, Shield, Sparkles, UserPlus } from 'lucide-react'
import { Button } from './ui/Button'
import { Field, TextInput } from './ui/Field'
import { Banner } from './ui/Banner'
import { Panel } from './ui/Panel'
import { fadeUp } from '../lib/motion'

interface Props {
  error: string
  googleEnabled: boolean
  onLogin: (username: string, password: string, remember: boolean) => Promise<boolean>
  onSignup: (username: string, email: string, password: string) => Promise<boolean>
}

function GoogleIcon() {
  return (
    <svg className="size-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.55-5.17 3.55-8.65z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3c-1.08.72-2.47 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.09A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28V6.63H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.37l4-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.27 6.63l4 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  )
}

const FEATURES = [
  { icon: ScrollText, title: 'Living chronicle', copy: 'Narration, dialogue, and the Arbiter’s rulings land in a readable campaign log.' },
  { icon: Dices, title: 'Dice and checks', copy: 'Ability checks resolve with a D&D-flavoured engine before the scene continues.' },
  { icon: Shield, title: 'Your table, your keys', copy: 'Bring OpenRouter, a local model, or another OpenAI-compatible provider.' },
]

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
    <div className="mx-auto grid w-[min(1120px,calc(100%-1.5rem))] flex-1 items-start gap-8 py-6 sm:items-center sm:py-8 lg:grid-cols-[1.1fr_0.9fr] lg:py-12">
      <motion.section variants={fadeUp} initial="hidden" animate="show" className="hidden lg:block">
        <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-line bg-white/4 px-3 py-1 text-xs tracking-[0.18em] text-gold uppercase">
          <Sparkles className="size-3.5" /> Tabletop companion
        </p>
        <h2 className="font-display text-4xl leading-tight tracking-wide text-gold-bright xl:text-5xl">
          Sit down. The world is already turning.
        </h2>
        <p className="mt-4 max-w-xl font-prose text-lg leading-relaxed text-parchment">
          Generate a hero, assemble a realm, and play turn by turn. The chronicle keeps the map, the folk, and the consequences.
        </p>
        <div className="mt-8 grid gap-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="flex gap-3 rounded-2xl border border-line/70 bg-white/3 p-4">
              <feature.icon className="mt-0.5 size-5 shrink-0 text-gold" />
              <div>
                <strong className="font-display text-sm tracking-wide text-gold-bright">{feature.title}</strong>
                <p className="mt-1 text-sm text-muted">{feature.copy}</p>
              </div>
            </div>
          ))}
        </div>
      </motion.section>

      <motion.div variants={fadeUp} initial="hidden" animate="show" transition={{ delay: 0.06 }}>
        <Panel className="mx-auto w-full max-w-md p-6 sm:p-8">
          <p className="text-sm text-muted lg:hidden">A tabletop chronicle, generated as you play.</p>
          <Tabs.Root value={mode} onValueChange={(value) => setMode(value as 'signin' | 'signup')}>
            <Tabs.List className="mt-3 mb-5 grid grid-cols-2 rounded-full border border-line bg-ink p-1">
              <Tabs.Trigger
                value="signin"
                className="inline-flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm text-muted data-[state=active]:bg-gold data-[state=active]:text-[#1a1208]"
              >
                <KeyRound className="size-4" /> Sign in
              </Tabs.Trigger>
              <Tabs.Trigger
                value="signup"
                className="inline-flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm text-muted data-[state=active]:bg-gold data-[state=active]:text-[#1a1208]"
              >
                <UserPlus className="size-4" /> Sign up
              </Tabs.Trigger>
            </Tabs.List>

            <h2 className="font-display text-2xl tracking-wide text-gold-bright">
              {mode === 'signin' ? 'Enter the chronicle' : 'Swear a new name'}
            </h2>

            {googleEnabled && (
              <>
                <a
                  className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-full border border-line bg-[#f7f3ea] px-4 py-2.5 font-semibold text-[#1a1208] no-underline hover:brightness-95"
                  href="/auth/google/login"
                >
                  <GoogleIcon />
                  Continue with Google
                </a>
                <p className="my-4 text-center text-sm text-muted">or use a local account</p>
              </>
            )}

            <form onSubmit={submit} className={googleEnabled ? '' : 'mt-4'}>
              <Field label="Username" htmlFor="username">
                <TextInput id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
              </Field>
              {mode === 'signup' && (
                <Field label="Email" htmlFor="email">
                  <TextInput id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
                </Field>
              )}
              <Field label="Password" htmlFor="password">
                <TextInput
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  required
                />
              </Field>
              {mode === 'signin' && (
                <label className="mb-3 flex items-center gap-2 text-sm text-muted">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                  Stay signed in
                </label>
              )}
              {error && <Banner tone="error">{error}</Banner>}
              <Button variant="gold" type="submit" disabled={busy} className="mt-1 w-full">
                {mode === 'signin' ? 'Enter the chronicle' : 'Create account'}
              </Button>
            </form>
          </Tabs.Root>
        </Panel>
      </motion.div>
    </div>
  )
}
