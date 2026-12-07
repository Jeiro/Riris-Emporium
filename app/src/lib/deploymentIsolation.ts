import { developmentIsolationIssues } from './developmentIsolation.ts';

interface Environment {
  VITE_APP_ENV?: string;
  VITE_EXPECTED_SUPABASE_PROJECT_REF?: string;
  VITE_SUPABASE_URL?: string;
  VITE_CLERK_PUBLISHABLE_KEY?: string;
  VITE_DEPLOYMENT_CONTEXT?: string;
}

// Deployment context is injected by vite.config, not taken from a public env file.
// Explicit staging/preview modes fail closed even in production-optimized builds.
export function deploymentIsolationIssues(env: Environment, mode = ''): string[] {
  const scope = env.VITE_APP_ENV?.trim() || '';
  const context = env.VITE_DEPLOYMENT_CONTEXT || mode;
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
