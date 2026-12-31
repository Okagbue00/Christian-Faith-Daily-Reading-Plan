import { useState } from 'react'
import { EmailSignIn } from './account'
import Logo from './logo'
import './sign-in.css'

/** An expired or used email link comes back with its reason in the address. */
const linkError = new URLSearchParams(window.location.hash.slice(1)).get('error_description')

export default function SignIn({ onGuest }: { onGuest: () => Promise<void> }) {
  const [pending, setPending] = useState(false)
  return (
    <main className="sign-in">
      <div className="sign-in-art">
        <p className="sign-in-brand"><Logo size={52} /> Daily Grace</p>
        <blockquote>“Thy word is a lamp unto my feet, and a light unto my path.”<cite>Psalm 119:105</cite></blockquote>
      </div>
      <div className="sign-in-side">
        <div className="sign-in-form">
          <h1>Sign in to Daily Grace</h1>
          {linkError && <p className="account-error" role="alert">{linkError}. Request a new link below.</p>}
          <EmailSignIn />
          <p className="sign-in-or"><span>or</span></p>
          <button type="button" className="sign-in-guest" disabled={pending} onClick={() => {
            setPending(true)
            void onGuest().finally(() => setPending(false))
          }}>{pending ? 'Opening…' : 'Continue as guest'}</button>
          <p className="sign-in-note">No email needed. You can add one later to keep your progress.</p>
        </div>
      </div>
    </main>
  )
}
