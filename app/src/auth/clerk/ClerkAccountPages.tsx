import { useState } from 'react';
import { SignIn, SignUp, UserProfile, useClerk } from '@clerk/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { clerkReturnDestination } from './returnDestination';
import type { ClerkSessionController } from './sessionController';

// Prepared only. At cutover mount /login/* and /register/* under the single router.
// SignIn owns password recovery/session tasks; enable and verify instance settings.
export function ClerkLogin() {
  const location = useLocation();
  const destination = clerkReturnDestination(location.state, location.search);
  return <SignIn routing="path" path="/login" forceRedirectUrl={destination}
    signUpForceRedirectUrl={destination} signUpUrl={`/register?redirect=${encodeURIComponent(destination)}`} />;
}
export function ClerkRegister() {
  const location = useLocation();
  const destination = clerkReturnDestination(location.state, location.search);
  return <SignUp routing="path" path="/register" forceRedirectUrl={destination}
    signInForceRedirectUrl={destination} signInUrl={`/login?redirect=${encodeURIComponent(destination)}`} />;
}
export const ClerkProfile = () => <UserProfile routing="hash" />;

export function ClerkSignOut({ controller }: { controller: ClerkSessionController }) {
  const { signOut } = useClerk();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const logout = async () => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await controller.logout(() => signOut());
      navigate('/', { replace: true });
    } catch {
      setError('Sign-out could not be confirmed. Please retry.');
    } finally { setPending(false); }
  };
  return <>
    <button type="button" disabled={pending} onClick={() => { void logout(); }}>{pending ? 'Signing out…' : 'Sign out'}</button>
    {error && <p role="alert">{error}</p>}
  </>;
}
