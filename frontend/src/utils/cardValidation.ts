// Simulated card validation utilities — no real payment processing.

export type CardBrand = 'VISA' | 'MASTERCARD' | 'UNKNOWN';

export function luhn(num: string): boolean {
  const digits = num.replace(/\D/g, '');
  if (digits.length !== 16) return false;
  let sum = 0, even = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i], 10);
    if (even) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    even = !even;
  }
  return sum % 10 === 0;
}

export function detectBrand(digits: string): CardBrand {
  const clean = digits.replace(/\D/g, '');
  if (clean.startsWith('4')) return 'VISA';
  if (clean.startsWith('5')) return 'MASTERCARD';
  return 'UNKNOWN';
}

export function brandLabel(brand: CardBrand): string {
  if (brand === 'VISA') return 'Visa';
  if (brand === 'MASTERCARD') return 'Mastercard';
  return 'Card';
}

export function isExpiryValid(month: number, year: number): boolean {
  const now = new Date();
  const curYear = now.getFullYear() % 100;
  const curMonth = now.getMonth() + 1;
  if (year < curYear) return false;
  if (year === curYear && month < curMonth) return false;
  return true;
}

export function parseExpiry(value: string): { month: number; year: number } | null {
  const match = value.match(/^(\d{2})\/(\d{2})$/);
  if (!match) return null;
  return { month: parseInt(match[1], 10), year: parseInt(match[2], 10) };
}

export function formatCardNumber(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})(?=.)/g, '$1 ');
}

export function formatExpiry(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 4);
  if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

// Demo card rules — only applied when card number is entered live, never for stored cards.
export function simulatePaymentResult(rawDigits: string): boolean {
  return rawDigits !== '4000000000000002';
}
