'use client';
import { useActionState, useState } from 'react';
import { useRouter } from 'next/navigation';
import CopyButton from '@/components/CopyButton';
import { claimCode, type ClaimState } from './actions';

export default function ClaimForm() {
  const [state, action, pending] = useActionState<ClaimState, FormData>(claimCode, {});
  const [saved, setSaved] = useState(false);
  const router = useRouter();

  if (state.code) {
    const download = () => {
      const blob = new Blob([`LJLA – FIEC Vanguards Class Election\nVoting code: ${state.code}\n\nKeep this private. It works once.\n`], { type: 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ljla-fiec-voting-code.txt';
      a.click();
    };
    return (
      <div className="stack">
        <div className="steps"><span>Sign in</span><span className="on">Your code</span><span>Ballot</span><span>Receipt</span></div>
        <h1>Your voting code</h1>
        <div className="code" aria-label="Your voting code">{state.code}</div>
        <div className="row"><CopyButton text={state.code} label="Copy code" /><button type="button" className="btn secondary small" onClick={download}>Download as file</button></div>
        <p className="notice"><b>This is the only time the code will be shown.</b> FIEC does not know which code is yours, so a lost code cannot be replaced. You will be signed out when you continue, and then vote using only the code.</p>
        <label className="option" style={{ alignItems: 'center' }}>
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          <span>I have copied or saved my code</span>
        </label>
        <button
          className="btn block"
          disabled={!saved}
          onClick={async () => {
            sessionStorage.setItem('fiec_code', state.code!);
            // Sign out before voting, so the ballot is never cast from a signed-in session.
            await fetch('/auth/signout', { method: 'POST', redirect: 'manual' }).catch(() => {});
            router.push('/vote');
          }}
        >
          Continue to the ballot
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="stack" data-nobusy>
      <div className="steps"><span>Sign in</span><span className="on">Your code</span><span>Ballot</span><span>Receipt</span></div>
      <h1>Get your voting code</h1>
      <p>You&apos;re on the voter roll. You&apos;ll now get a private, one-time voting code.</p>
      <ul className="small">
        <li>Your code is <b>not linked to your name or email</b>. Not even FIEC can see who used which code.</li>
        <li>It will be shown <b>once</b>. Copy or download it before you continue.</li>
        <li>You&apos;ll then be signed out and vote using only the code.</li>
      </ul>
      <label className="option" style={{ alignItems: 'center' }}>
        <input type="checkbox" name="confirm" />
        <span>I&apos;m ready to save my code now</span>
      </label>
      {state.error && <p className="alert">{state.error}</p>}
      <button className="btn block" disabled={pending}>{pending ? 'Generating…' : 'Generate my voting code'}</button>
    </form>
  );
}
