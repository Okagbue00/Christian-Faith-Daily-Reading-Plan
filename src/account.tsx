import { useState, type FormEvent } from 'react'
import { createClient, type Session } from '@supabase/supabase-js'
import type { SyncStatus } from './progress'

export const supabase = createClient(`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co`, import.meta.env.VITE_SUPABASE_ANON_KEY)

type Mode = 'link' | 'signin' | 'signup'

const intro: Record<Mode, string> = {
  link: 'We’ll email you a link that signs you in, or creates your account if you’re new. There’s no password to remember.',
  signin: 'Sign in with your email and password.',
  signup: 'Use your email and a password to create your account.',
}
const action: Record<Mode, string> = { link: 'Email me a sign-in link', signin: 'Sign in', signup: 'Create account' }

function returnAddress() {
  const address = new URL(window.location.href)
  address.hash = ''
  address.search = ''
  return address.href
}

const message = (failure: unknown) => (failure instanceof Error && failure.message ? failure.message : 'Could not connect. Please try again.')

/** Email sign-in, used by the sign-in page and by guests who want to keep their progress. */
export function EmailSignIn({ upgradeGuest = false, onDone }: {
  /** True when a guest account is active, so the email is added to it instead of starting a new account. */
  upgradeGuest?: boolean
  onDone?: () => void
}) {
  const [mode, setMode] = useState<Mode>('link')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState('')

  async function send(email: string, password: string) {
    const emailRedirectTo = returnAddress()
    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      return onDone?.()
    }
    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo } })
      if (error) throw error
      if (data.session) return onDone?.()
      return setSentTo(email)
    }
    if (upgradeGuest) {
      const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo })
      if (!error) return setSentTo(email)
      // The address already has an account: sign in to that one, and the guest's days are added to it.
      if (error.code !== 'email_exists') throw error
    }
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo } })
    if (error) throw error
    setSentTo(email)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setError('')
    setPending(true)
    try {
      await send(String(data.get('email')).trim(), String(data.get('password') ?? ''))
    } catch (failure) {
      setError(message(failure))
    } finally {
      setPending(false)
    }
  }

  function change(next: Mode) {
    setMode(next)
    setSentTo('')
    setError('')
  }

  if (sentTo) {
    return (
      <div className="account-sent">
        <p role="status">Check your email. We sent a link to <strong className="account-email">{sentTo}</strong>. Open it in this browser to finish.</p>
        <button type="button" className="account-switch" onClick={() => change(mode === 'signup' ? 'signin' : 'link')}>{mode === 'signup' ? 'I’ve confirmed my email. Sign in' : 'Use a different email'}</button>
      </div>
    )
  }

  return (
    <>
      <p>{intro[mode]}</p>
      <form className="account-form" onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        {mode !== 'link' && <label>Password<input key={mode} name="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={mode === 'signup' ? 6 : undefined} required /></label>}
        <button className="primary" disabled={pending} type="submit">{pending ? 'Please wait…' : action[mode]}</button>
      </form>
      <div className="account-options">
        <button type="button" className="account-switch" disabled={pending} onClick={() => change(mode === 'link' ? 'signin' : 'link')}>{mode === 'link' ? 'Use a password instead' : 'Email me a link instead'}</button>
        {mode !== 'link' && !upgradeGuest && <button type="button" className="account-switch" disabled={pending} onClick={() => change(mode === 'signin' ? 'signup' : 'signin')}>{mode === 'signup' ? 'I already have an account' : 'Create an account'}</button>}
      </div>
      {error && <p className="account-error" role="alert">{error}</p>}
    </>
  )
}

export default function Account({ session, status, chaptersRead, onSignOut, onDone }: {
  session: Session | null
  status: SyncStatus
  chaptersRead: number
  onSignOut: () => Promise<void>
  onDone: () => void
}) {
  const [pending, setPending] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const guest = !session || Boolean(session.user.is_anonymous)

  async function signOut() {
    setError('')
    setPending(true)
    try {
      await onSignOut()
      onDone()
    } catch (failure) {
      setError(message(failure))
      setPending(false)
    }
  }

  return (
    <>
      <div className="eyebrow intro-label">DAILY GRACE ACCOUNT</div>
      <h2 id="panel-title">{guest ? 'Save your progress' : 'Your account'}</h2>
      {guest ? (
        <>
          <p>You’re using a guest account, which works only in this browser. {chaptersRead ? `Add your email to keep the ${chaptersRead === 1 ? 'chapter' : `${chaptersRead.toLocaleString('en-US')} chapters`} you’ve read and open your progress on any device.` : 'Add your email to use it on any device.'}</p>
          <EmailSignIn upgradeGuest={Boolean(session)} onDone={onDone} />
          <hr />
          {confirming ? (
            <>
              <p>Leaving erases this guest account’s progress. It can’t be brought back.</p>
              <div className="account-options">
                <button type="button" className="account-switch" disabled={pending} onClick={() => void signOut()}>{pending ? 'Leaving…' : 'Erase and leave'}</button>
                <button type="button" className="account-switch" disabled={pending} onClick={() => setConfirming(false)}>Stay</button>
              </div>
            </>
          ) : <button type="button" className="account-switch" onClick={() => setConfirming(true)}>Leave guest account</button>}
        </>
      ) : (
        <>
          <p>Signed in as <strong className="account-email">{session.user.email}</strong>.</p>
          <p role="status">{status === 'saving' ? 'Saving your progress…' : status === 'error' ? 'Your progress is safe in this browser but hasn’t reached your account yet.' : 'Your progress is saved. Sign in on any device to carry on.'}</p>
          <button className="primary panel-action" type="button" disabled={pending} onClick={() => void signOut()}>{pending ? 'Signing out…' : 'Sign out'}</button>
        </>
      )}
      {error && <p className="account-error" role="alert">{error}</p>}
    </>
  )
}
