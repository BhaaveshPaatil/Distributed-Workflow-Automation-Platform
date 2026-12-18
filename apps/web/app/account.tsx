import { minimumPasswordLength } from '@workflow/contracts';
import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { LogIn, LogOut } from 'lucide-react';
import { account } from './client';
import './account.css';
export default function Account({ email }: { email: string | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reset, recover] = useState(false);
  const [register, toggle] = useState(false),
    [error, warn] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(data: FormData) {
    setBusy(true);
    warn('');
    try {
      if (reset) {
        await account({ action: 'reset', code: data.get('code'), password: data.get('password') });
        recover(false);
        setBusy(false);
        warn('Password updated. Sign in with the new password.');
        return;
      }
      await account(
        email
          ? { action: 'logout' }
          : {
              action: register ? 'register' : 'login',
              email: data.get('email'),
              password: data.get('password'),
            },
      );
      window.location.reload();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Try again');
      setBusy(false);
    }
  }
  return (
    <>
      <button title={email ?? 'Sign in'} onClick={() => ref.current?.showModal()}>
        {email ? <LogOut /> : <LogIn />}
        <span>{email ? 'Sign out' : 'Sign in or register'}</span>
      </button>
      {createPortal(
        <dialog
          onClose={() => {
            recover(false);
            toggle(false);
            warn('');
            ref.current?.querySelector('form')?.reset();
          }}
          className="identity"
          ref={ref}
        >
          <form
            key={reset ? 'reset' : register ? 'register' : 'login'}
            onSubmit={(e) => {
              e.preventDefault();
              void submit(new FormData(e.currentTarget));
            }}
          >
            <h2>
              {reset
                ? 'Reset password'
                : email
                  ? 'Sign out?'
                  : register
                    ? 'Create a private workspace'
                    : 'Sign in to Relay'}
            </h2>
            {email ? (
              <p>Signed in as {email}. Signing out returns you to the shared demo.</p>
            ) : (
              <>
                {reset ? (
                  <>
                    <p>
                      In a private terminal in the Relay project folder, run{' '}
                      <code>pnpm recovery</code> and enter your account email. The code expires in
                      15 minutes.
                    </p>
                    <label>
                      One-time code
                      <input
                        required
                        type="password"
                        name="code"
                        autoComplete="one-time-code"
                        minLength={64}
                        maxLength={64}
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <p>
                      Your private workflows stay separate from the shared demo on this computer.
                    </p>
                    <label>
                      Email
                      <input
                        required
                        type="email"
                        name="email"
                        autoComplete="username"
                        maxLength={254}
                      />
                    </label>
                  </>
                )}
                <label>
                  {reset ? 'New password' : 'Password'}
                  <input
                    required
                    type="password"
                    name="password"
                    autoComplete={register || reset ? 'new-password' : 'current-password'}
                    minLength={register || reset ? minimumPasswordLength : 1}
                    maxLength={128}
                  />
                </label>
                {(register || reset) && (
                  <small>Use at least {minimumPasswordLength} characters. Keep it private.</small>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} type="submit">
              {reset
                ? 'Reset password'
                : email
                  ? 'Sign out'
                  : register
                    ? 'Create account'
                    : 'Sign in'}
            </button>
            {!email && !register && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  recover(!reset);
                  warn('');
                }}
              >
                {reset ? 'Back to sign in' : 'Forgot password?'}
              </button>
            )}
            {!email && !reset && (
              <button
                disabled={busy}
                type="button"
                onClick={() => {
                  toggle(!register);
                  warn('');
                }}
              >
                {register || reset ? 'Already registered? Sign in' : 'Create an account'}
              </button>
            )}
            <button disabled={busy} type="button" onClick={() => ref.current?.close()}>
              Cancel
            </button>
          </form>
        </dialog>,
        document.body,
      )}
    </>
  );
}
