/** One spelling per number, so a guest is recognised however they type it. Null if unusable. */
export function normalizePhone(input: string): string | null {
  const hasPlus = input.trim().startsWith('+');
  const digits = input.replace(/\D/g, '');
  if (hasPlus) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  const local = digits.replace(/^(?:91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}
