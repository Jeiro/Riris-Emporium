// Only local destinations reach SDK redirect props. Do not accept redirect_url.
export function clerkReturnDestination(state: unknown, search: string): string {
  const query = new URLSearchParams(search).get('redirect');
  let destination = query === 'checkout' ? '/checkout' : query || '/';
  if (typeof state === 'object' && state !== null && 'from' in state) {
    const from = state.from;
    if (typeof from === 'object' && from !== null && 'pathname' in from && typeof from.pathname === 'string') {
      destination = from.pathname;
      if ('search' in from && typeof from.search === 'string' && from.search.startsWith('?')) destination += from.search;
      if ('hash' in from && typeof from.hash === 'string' && from.hash.startsWith('#')) destination += from.hash;
    }
  }
  if (!destination.startsWith('/') || destination.startsWith('//') || /[\\\s]/.test(destination)
    || /%0[0-9a-f]|%1[0-9a-f]|%7f|%5c/i.test(destination)) return '/';
  try {
    const url = new URL(destination, 'https://store.invalid');
    if (url.origin !== 'https://store.invalid' || /^\/(login|register)(\/|$)/.test(url.pathname)) return '/';
    return url.pathname + url.search + url.hash;
  } catch { return '/'; }
}
