import { validatePublicConfig } from '../../lib/publicConfig';
import { developmentIsolationIssues } from '../../lib/developmentIsolation';
import type { PublicEnvironment } from '../../lib/publicConfig';

// This factory is for the staged DEVELOPMENT integration only, in every build mode.
// Syntax validation does not establish project ownership, issuer trust or RLS.
export function validateClerkConfig(env: PublicEnvironment) {
  const config = validatePublicConfig(env);
  const publishableKey = typeof env.VITE_CLERK_PUBLISHABLE_KEY === 'string' ? env.VITE_CLERK_PUBLISHABLE_KEY.trim() : '';
  const databaseKey = env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY?.trim() || '';
  let valid = false;
  if (publishableKey.startsWith('pk_test_')) {
    try {
      const decoded = atob(publishableKey.slice('pk_test_'.length));
      valid = /^[a-z0-9]+(?:-[a-z0-9]+)*\.clerk\.accounts\.dev\$$/.test(decoded);
    } catch { valid = false; }
  }
  return { ...config, key: databaseKey, publishableKey, issues: [...config.issues,
    ...developmentIsolationIssues(config.url, true),
    ...(!databaseKey.startsWith('sb_publishable_') || databaseKey.length <= 'sb_publishable_'.length
      ? ['Set VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY to the approved development project public publishable key.'] : []),
    ...(env.VITE_SUPABASE_ANON_KEY?.trim() ? ['Remove VITE_SUPABASE_ANON_KEY from the development mode configuration to avoid mixed project keys.'] : []),
    ...(!valid ? ['Set VITE_CLERK_PUBLISHABLE_KEY to a development pk_test_ key for a Clerk development instance. Never use a secret key.'] : [])] };
}
