import { describe, expect, it } from 'vitest';
import { calculateTotals, formatMoney, parseDecimal, toDecimal } from './money';
import { readValidity } from './quotations';

describe('totals, checked by hand', () => {
  it.each([
    // 2 x 1,500.00 + 1 x 250.50 = 3,250.50. 10% = 325.05. 14% of 2,925.45 = 409.563
    [
      [
        [2000, 150000],
        [1000, 25050],
      ],
      1000,
      1400,
      [325050, 32505, 40956, 333501],
    ],
    // 0.1 x 0.05 rounds up to 0.01
    [[[100, 5]], 0, 0, [1, 0, 0, 1]],
    // Three lines of 0.333 x 10.00 are 3.33 each, not 9.99 rounded at the end
    [
      [
        [333, 1000],
        [333, 1000],
        [333, 1000],
      ],
      0,
      1400,
      [999, 0, 140, 1139],
    ],
    // 14% of 0.25 is exactly 0.035, half up
    [[[1000, 25]], 0, 1400, [25, 0, 4, 29]],
    [[[1000, 100000]], 10000, 1400, [100000, 100000, 0, 0]],
    // Too large for a multiplication with ordinary numbers
    [[[999_999_999, 999_999]], 333, 1400, [999998999000, 33299966667, 135337864527, 1102036896860]],
  ] as const)('%j with %i and %i', (lines, discount, tax, expected) => {
    const items = lines.map(([quantityMilli, unitPriceMinor]) => ({
      quantityMilli,
      unitPriceMinor,
    }));
    const { subtotalMinor, discountMinor, taxMinor, totalMinor } = calculateTotals(
      items,
      discount,
      tax,
    );
    expect([subtotalMinor, discountMinor, taxMinor, totalMinor]).toEqual(expected);
  });

  it('are zero without lines', () => {
    expect(calculateTotals([], 1000, 1400).totalMinor).toBe(0);
  });
});

it.each([
  ['1234.5', 2, 123450],
  ['1,234,567.89', 2, 123456789],
  ['٢٫٥', 3, 2500],
  ['١٬٢٣٤', 2, 123400],
  ['0', 2, 0],
  ['1,5', 2, null],
  ['1.234', 2, null],
  ['-5', 2, null],
  ['1e5', 2, null],
  ['', 2, null],
  ['1234567890123', 2, null],
])('reads %s with %i digits', (text, digits, expected) => {
  expect(parseDecimal(text, digits)).toBe(expected);
});

it('writes what it can read again', () => {
  for (const value of [0, 5, 50, 100, 123450, 1000000]) {
    expect(parseDecimal(toDecimal(value, 2), 2)).toBe(value);
  }
  expect(toDecimal(2500, 3)).toBe('2.5');
  expect(formatMoney(333501, 'EGP')).toBe('3,335.01 EGP');
  expect(formatMoney(5)).toBe('0.05');
  expect(formatMoney(123456789012)).toBe('1,234,567,890.12');
});

it.each([
  ['15 days', 15],
  ['١٥ يوم', 15],
  ['2 weeks', 14],
  ['30 days after order', null],
  ['1 month', null],
  ['', null],
  [null, null],
])('reads the validity %s', (text, days) => {
  expect(readValidity(text)).toBe(days);
});
