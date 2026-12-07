// Owner-confirmed production identity. Never contact this project in development.
const productionReference = 'zsbsvlizuisbjnbtyezq';

export function developmentIsolationIssues(value: string, canonicalProject = false): string[] {
  try {
    const url = new URL(value.trim());
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    if (hostname.split('.').some(part => part === productionReference)) {
      return ['VITE_SUPABASE_URL selects the production project. Development access is blocked.'];
    }
    if (canonicalProject && (url.protocol !== 'https:' || !/^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname)
      || url.port || url.username || url.password || url.search || url.hash || url.pathname !== '/')) {
      return ['VITE_SUPABASE_URL must be the canonical HTTPS URL of a separate approved development project.'];
    }
  } catch {
    return ['Set VITE_SUPABASE_URL to a valid development project URL.'];
  }
  return [];
}
