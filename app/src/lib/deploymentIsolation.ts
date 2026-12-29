import { developmentIsolationIssues } from './developmentIsolation.ts';

interface Environment {
  VITE_APP_ENV?: string;
  VITE_EXPECTED_SUPABASE_PROJECT_REF?: string;
  VITE_SUPABASE_URL?: string;
  VITE_CLERK_PUBLISHABLE_KEY?: string;
  VITE_DEPLOYMENT_CONTEXT?: string;
  VITE_SAVED_ORDER_CHECKOUT?: string;
}

export const LIVE_PROJECT_URL = 'https://zsbsvlizuisbjnbtyezq.supabase.co';
const LIVE_PROJECT_REF = 'zsbsvlizuisbjnbtyezq';

// Owner decision (2026-12-30): Vercel preview links use the live database so they show
// real products, logins and carts. They never save orders (mainStore is false outside
// production, so checkout only opens WhatsApp) and staff writes are refused
// (lib/previewWrites.ts). Only an unambiguous live configuration is accepted.
function livePreviewIssues(env: Environment): string[] {
  const issues: string[] = [];
  const scope = env.VITE_APP_ENV?.trim() || '';
  if (scope && scope !== 'production') issues.push('A preview using the live database must not set VITE_APP_ENV to development or staging.');
  const reference = env.VITE_EXPECTED_SUPABASE_PROJECT_REF?.trim() || '';
  if (reference && reference !== LIVE_PROJECT_REF) issues.push('VITE_EXPECTED_SUPABASE_PROJECT_REF does not match the live project.');
  if (env.VITE_SAVED_ORDER_CHECKOUT === 'true') issues.push('Saved-order checkout cannot be enabled on a preview using the live database.');
  return issues;
}

// Deployment context is injected by vite.config, not taken from a public env file.
// Explicit staging/preview modes fail closed even in production-optimized builds.
export function deploymentIsolationIssues(env: Environment, mode = ''): string[] {
  const scope = env.VITE_APP_ENV?.trim() || '';
  const context = env.VITE_DEPLOYMENT_CONTEXT || mode;
  if (context === 'preview' && env.VITE_SUPABASE_URL?.trim() === LIVE_PROJECT_URL) return livePreviewIssues(env);
  const nonproduction = ['staging', 'preview', 'isolated'].includes(context)
    || ['staging', 'development'].includes(scope);
  const issues: string[] = [];
  if (scope && !['development', 'staging', 'production'].includes(scope)) {
    issues.push('VITE_APP_ENV must identify development, staging or production.');
  }
  if (!nonproduction) return issues; // Preserve the existing legacy production configuration.
  if (!['development', 'staging'].includes(scope)) {
    issues.push('Set VITE_APP_ENV to development or staging for this deployment.');
  }
  const url = env.VITE_SUPABASE_URL || '';
  issues.push(...developmentIsolationIssues(url, true));
  const reference = env.VITE_EXPECTED_SUPABASE_PROJECT_REF?.trim() || '';
  if (!/^[a-z0-9]{20}$/.test(reference)) {
    issues.push('Set VITE_EXPECTED_SUPABASE_PROJECT_REF to the approved nonproduction project reference.');
  } else {
    try {
      if (new URL(url).hostname !== `${reference}.supabase.co`) {
        issues.push('VITE_SUPABASE_URL does not match VITE_EXPECTED_SUPABASE_PROJECT_REF.');
      }
    } catch { /* Canonical URL validation above supplies the error. */ }
  }
  if (env.VITE_CLERK_PUBLISHABLE_KEY?.trim() && !env.VITE_CLERK_PUBLISHABLE_KEY.trim().startsWith('pk_test_')) {
    issues.push('VITE_CLERK_PUBLISHABLE_KEY must select a development instance for nonproduction.');
  }
  return issues;
}
