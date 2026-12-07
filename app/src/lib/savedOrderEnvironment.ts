export function savedOrderEnvironment(env: Record<string, string | undefined>, mode: string) {
  const enabled = env.VITE_SAVED_ORDER_CHECKOUT === 'true';
  if (!enabled) return { enabled: false, apiUrl: '' };
  if (env.VITE_DEPLOYMENT_CONTEXT === 'preview' && env.VITE_APP_ENV === 'staging'
    && env.VITE_EXPECTED_SUPABASE_PROJECT_REF === 'vzrixfhcicogwgvlwrhi'
    && env.VITE_SUPABASE_URL === 'https://vzrixfhcicogwgvlwrhi.supabase.co' && !env.VITE_ORDER_API_URL) {
    return { enabled: true, apiUrl: '' };
  }
  if (mode !== 'isolated' || env.VITE_APP_ENV !== 'development'
    || env.VITE_EXPECTED_SUPABASE_PROJECT_REF !== 'vzrixfhcicogwgvlwrhi'
    || env.VITE_SUPABASE_URL !== 'https://vzrixfhcicogwgvlwrhi.supabase.co'
    || env.VITE_ORDER_API_URL !== 'http://127.0.0.1:5181') {
    throw new Error('Check the isolated development or staging preview settings for saved-order checkout.');
  }
  return { enabled: true, apiUrl: env.VITE_ORDER_API_URL };
}
