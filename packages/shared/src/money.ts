// Money is counted in whole piastres or cents, quantities in thousandths, rates in hundredths of a
// percent. No step uses fractions, because 0.1 + 0.2 is not 0.3 on a computer.

/** The largest amount that every step can hold exactly: 10 billion. */
export const MAX_AMOUNT_MINOR = 1_000_000_000_000;

/** Divides and rounds half up, the way it is done by hand. Not for negative values. */
function divide(value: bigint, by: bigint): number {
  return Number((value + by / 2n) / by);
}

export type LineAmount = { quantityMilli: number; unitPriceMinor: number };
export type Totals = {
  lines: number[];
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
};

/** Each line is rounded, then the discount on the sum, then the tax on what is left. */
export function calculateTotals(
  items: readonly LineAmount[],
  discountBp: number,
  taxBp: number,
): Totals {
  const lines = items.map(({ quantityMilli, unitPriceMinor }) =>
    divide(BigInt(quantityMilli) * BigInt(unitPriceMinor), 1000n),
  );
  const subtotalMinor = lines.reduce((sum, line) => sum + line, 0);
  const discountMinor = divide(BigInt(subtotalMinor) * BigInt(discountBp), 10_000n);
  const taxMinor = divide(BigInt(subtotalMinor - discountMinor) * BigInt(taxBp), 10_000n);
  return {
    lines,
    subtotalMinor,
    discountMinor,
    taxMinor,
    totalMinor: subtotalMinor - discountMinor + taxMinor,
  };
}

/** Western digits, so that numbers typed on an Arabic keyboard work too. */
export const toWesternDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');

/** "1,234.5" with two digits becomes 123450. Null when it is no such number. */
export function parseDecimal(text: string, digits: number): number | null {
  const plain = toWesternDigits(text).trim();
  // Commas only where they separate thousands: "1,5" could mean two different things
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(plain)) return null;
  const [whole = '', part = ''] = plain.replace(/,/g, '').split('.');
  if (part.length > digits || whole.length > 12) return null;
  return Number(whole + part.padEnd(digits, '0'));
}

/** The opposite, for a field that can be edited: 123450 becomes "1234.5". */
export function toDecimal(value: number, digits: number): string {
  const all = String(value).padStart(digits + 1, '0');
  const part = all.slice(all.length - digits).replace(/0+$/, '');
  return all.slice(0, all.length - digits) + (part ? `.${part}` : '');
}

/** "1,234.50". The same digits in both languages, as in the approved design. */
export function formatMoney(minor: number, currency?: string): string {
  const all = String(minor).padStart(3, '0');
  const whole = all.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, ',');
  return `${whole}.${all.slice(-2)}${currency ? ` ${currency}` : ''}`;
}
