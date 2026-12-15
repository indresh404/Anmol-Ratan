export const PASSWORD_MIN_LENGTH = 10;

export interface PasswordStrengthResult {
  valid: boolean;
  issues: string[];
  score: number; // 0..4
}

/**
 * Client + server safe password policy. Used by the setup/reset pages so the
 * user sees the same rules the server enforces before calling Supabase.
 */
export function checkPasswordStrength(password: string): PasswordStrengthResult {
  const issues: string[] = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    issues.push(`Use at least ${PASSWORD_MIN_LENGTH} characters.`);
  }
  if (!/[a-z]/.test(password)) issues.push('Add a lowercase letter.');
  if (!/[A-Z]/.test(password)) issues.push('Add an uppercase letter.');
  if (!/[0-9]/.test(password)) issues.push('Add a number.');
  if (!/[^A-Za-z0-9]/.test(password)) issues.push('Add a symbol.');

  let score = 0;
  if (password.length >= PASSWORD_MIN_LENGTH) score += 1;
  if (password.length >= 14) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  return { valid: issues.length === 0, issues, score: Math.min(score, 4) };
}

export const PASSWORD_RULES = [
  `At least ${PASSWORD_MIN_LENGTH} characters`,
  'One uppercase and one lowercase letter',
  'At least one number',
  'At least one symbol',
];
