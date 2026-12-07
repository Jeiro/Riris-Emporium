// Only operation keys and SHA-256 fingerprints are stored, never customer fields.
// Account scoping and a stable key survive retries and a same-tab reload.
export async function checkoutAttempt(storage: Pick<Storage, 'getItem' | 'setItem'>, owner: string, request: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(request)));
  const fingerprint = [...new Uint8Array(bytes)].map(v => v.toString(16).padStart(2, '0')).join('');
  const name = `riris:checkout-attempts:v1:${owner}`;
  let attempts: Record<string, string>;
  try {
    attempts = JSON.parse(storage.getItem(name) || '{}');
    if (!attempts || Array.isArray(attempts) || typeof attempts !== 'object'
      || Object.entries(attempts).some(([key, value]) => !/^[a-f0-9]{64}$/.test(key)
        || typeof value !== 'string' || !/^[a-f0-9-]{36}$/i.test(value))) throw new Error();
    if (attempts[fingerprint]) return attempts[fingerprint];
    if (Object.keys(attempts).length >= 64) throw new Error();
    const key = crypto.randomUUID();
    attempts[fingerprint] = key;
    storage.setItem(name, JSON.stringify(attempts));
    return key;
  } catch {
    throw new Error('Could not preserve your order retry key. Review your orders before starting a new browser session.');
  }
}

// Release only the acknowledged operation. An uncertain submission retains its key.
export function completeCheckoutAttempt(storage: Pick<Storage, 'getItem' | 'setItem'>, owner: string, key: string) {
  const name = `riris:checkout-attempts:v1:${owner}`;
  const attempts: Record<string, string> = JSON.parse(storage.getItem(name) || '{}');
  const fingerprint = Object.keys(attempts).find(entry => attempts[entry] === key);
  if (fingerprint) {
    delete attempts[fingerprint];
    storage.setItem(name, JSON.stringify(attempts));
  }
}
