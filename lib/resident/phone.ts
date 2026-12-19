export const PHONE_REGISTRATION_EMAIL_DOMAIN = 'resident.anmolratan.local';

export function normalizePhoneDigits(phone: string): string {
  return String(phone || '').replace(/\D/g, '');
}

export function isPlausiblePhoneInput(phone: string): boolean {
  const raw = String(phone || '').trim();
  if (!/^[0-9+\- ]+$/.test(raw)) return false;
  const digits = normalizePhoneDigits(raw);
  return digits.length >= 10 && digits.length <= 15;
}

export function phoneRegistrationEmail(phone: string): string {
  return `phone-${normalizePhoneDigits(phone)}@${PHONE_REGISTRATION_EMAIL_DOMAIN}`;
}

export function isPhoneRegistrationEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase().endsWith(`@${PHONE_REGISTRATION_EMAIL_DOMAIN}`);
}
