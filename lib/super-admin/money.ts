/**
 * Monetary utilities using integer paise to prevent floating-point rounding errors.
 * 1 INR = 100 paise.
 */

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function formatINR(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/**
 * Simple interest calculation in integer paise:
 * Interest = Principal * (AnnualRateBps / 10000) * (Days / 365)
 */
export function calculateSimpleInterestPaise(
  principalPaise: number,
  annualRateBps: number,
  days: number,
  rounding: 'NEAREST_RUPEE' | 'ROUND_UP' | 'EXACT_PAISE' = 'NEAREST_RUPEE',
  maxCapPaise?: number | null
): number {
  if (principalPaise <= 0 || annualRateBps <= 0 || days <= 0) return 0;
  const rawPaise = (principalPaise * annualRateBps * days) / (10000 * 365);

  let result: number;
  if (rounding === 'NEAREST_RUPEE') {
    result = Math.round(rawPaise / 100) * 100;
  } else if (rounding === 'ROUND_UP') {
    result = Math.ceil(rawPaise / 100) * 100;
  } else {
    result = Math.round(rawPaise);
  }

  if (maxCapPaise && maxCapPaise > 0 && result > maxCapPaise) {
    return maxCapPaise;
  }
  return result;
}
