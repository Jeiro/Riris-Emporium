import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../services/authService';
import { supabase } from '../lib/supabase';

export const AccountRecovery = ({ reset = false }: { reset?: boolean }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!reset) return;
    let current = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!current) return;
      if (error || !data.user) setError('This recovery link is missing or expired. Request another link.');
      else { setVerified(true); window.history.replaceState(null, '', window.location.pathname); }
    }).catch(() => { if (current) setError('Could not verify the recovery session. Please retry.'); });
    return () => { current = false; };
  }, [reset]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (busy) return;
    setError(''); setMessage('');
    if (reset && (password.length < 8 || password !== confirmation)) {
      setError('Use at least 8 characters and matching passwords.'); return;
    }
    setBusy(true);
    try {
      if (reset) {
        if (!verified) throw new Error('Request a valid recovery link first.');
        await authService.resetPassword('', password);
        setPassword(''); setConfirmation('');
        setMessage('Password updated. You can now sign in with your new password.');
      } else {
        await authService.forgotPassword(email.trim());
        setMessage('If this email is registered, check your inbox for a recovery link. Delivery may take a few minutes.');
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'The request could not be confirmed.'); }
    finally { setBusy(false); }
  };
  return <main className="min-h-screen flex items-center justify-center bg-[#FAF7F2] p-6">
    <div className="w-full max-w-md bg-white p-8 rounded-2xl border border-[#D4C4A8] space-y-5 text-[#5D3A1A]">
      <h1 className="text-2xl font-bold">{reset ? 'Reset password' : 'Recover your account'}</h1>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {message && <p role="status">{message}</p>}
      <form onSubmit={submit} className="space-y-4">
        {reset ? <>
          <label className="block">New password<input aria-label="New password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="block w-full border rounded-lg p-3" /></label>
          <label className="block">Confirm password<input aria-label="Confirm password" type="password" required minLength={8} autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} className="block w-full border rounded-lg p-3" /></label>
        </> : <label className="block">Email<input aria-label="Email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="block w-full border rounded-lg p-3" /></label>}
        <button disabled={busy || (reset && !verified)} className="btn-primary w-full">{busy ? 'Please wait…' : reset ? 'Update password' : 'Request recovery link'}</button>
      </form>
      <Link to={reset ? '/forgot-password' : '/login'} className="underline">{reset ? 'Request another recovery link' : 'Back to sign in'}</Link>
    </div>
  </main>;
};
