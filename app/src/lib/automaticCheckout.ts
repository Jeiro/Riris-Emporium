export function customerWhatsAppNumber(input: string) {
  const digits = input.trim().replace(/[ ()-]/g,'');
  const normalized = /^0\d{10}$/.test(digits) ? '+234' + digits.slice(1)
    : /^234\d{10}$/.test(digits) ? '+' + digits : digits;
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) throw new Error('Enter your WhatsApp number with its country code, or an 11-digit Nigerian mobile number.');
  return normalized;
}

export function automaticOrderReceipt(value: unknown) {
  if (!value || typeof value !== 'object' || !('id' in value) || typeof value.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.id) ||
      !('reference' in value) || value.reference !== 'RE-' + value.id.toUpperCase()) throw new Error('Could not confirm your order. Retry with the same details.');
  return {id:value.id,reference:value.reference as string};
}
