// Server-only preparation. Never import this module into the storefront.
export interface StagingEnvironment {
  APP_ENV?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  EXPECTED_SUPABASE_PROJECT_REF?: string;
}
export function validateStagingEnvironment(env: StagingEnvironment) {
  const errors: string[] = [];
  if (!['development', 'staging'].includes(env.APP_ENV || '')) errors.push('APP_ENV');
  const ref = env.EXPECTED_SUPABASE_PROJECT_REF || '';
  if (!/^[a-z]{20}$/.test(ref) || ref === 'zsbsvlizuisbjnbtyezq') errors.push('EXPECTED_SUPABASE_PROJECT_REF');
  if (env.SUPABASE_URL !== `https://${ref}.supabase.co`) errors.push('SUPABASE_URL');
  // Only a public publishable key is required for Auth /user verification.
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.SUPABASE_PUBLISHABLE_KEY || '')
    || (env.SUPABASE_PUBLISHABLE_KEY?.length || 0) > 512) errors.push('SUPABASE_PUBLISHABLE_KEY');
  return errors;
}
