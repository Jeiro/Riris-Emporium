// Parse human-entered NGN without floating-point rounding or implicit zero fees.
export function ngnToMinor(input: string): number {
  const value = input.trim();
  if (!/^(0|[1-9][0-9]{0,10})(\.[0-9]{1,2})?$/.test(value)) {
    throw new Error('Enter an explicit NGN amount with up to two decimal places.');
  }
  const [whole, fraction = ''] = value.split('.');
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor)) throw new Error('Amount is too large.');
  return minor;
}
