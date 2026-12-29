export interface VerifiedState { userId: string | null; isLoading: boolean; error: string | null }

// Decide whether an Auth event can change who is signed in.
// A token refresh never changes the account, and the initial session is verified by
// initializeVerifiedUser itself. Re-verifying on them loaded the profile repeatedly and,
// on a device with a wrong clock, looped forever: verification refreshed the token,
// and the refresh event started verification again.
export function needsReverification(event: string, sessionUserId: string | null, state: VerifiedState) {
  if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') return false;
  if (sessionUserId && sessionUserId === state.userId && !state.isLoading && !state.error) return false;
  return true;
}
