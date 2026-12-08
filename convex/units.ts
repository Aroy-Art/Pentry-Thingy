// Shared by the schema, the extractor and the UI
export const UNITS = {
  pcs: "Pieces",
  kg: "Kilogram",
  g: "Gram",
  l: "Liter",
  dl: "Deciliter",
  cl: "Centiliter",
  ml: "Milliliter",
  m: "Meter",
} as const;

export type Unit = keyof typeof UNITS;

export const UNIT_KEYS = Object.keys(UNITS) as Unit[];

// Stored quantities are integers in the dimension's base unit, so adding and
// subtracting stock never drifts the way floats do (0.1 + 0.2 kg).
// Base units are a thousandth of the smallest unit people enter:
//   count  → 1/1000 piece (half a loaf = 500)
//   mass   → milligram    (0.915 kg = 915 000)
//   volume → microliter   (1.5 dl = 150 000)
//   length → millimeter
export type Dimension = "count" | "mass" | "volume" | "length";

export const BASE_UNIT: Record<Dimension, string> = {
  count: "1/1000 pcs",
  mass: "mg",
  volume: "µl",
  length: "mm",
};

export const UNIT_INFO: Record<Unit, { dimension: Dimension; factor: number }> = {
  pcs: { dimension: "count", factor: 1_000 },
  kg: { dimension: "mass", factor: 1_000_000 },
  g: { dimension: "mass", factor: 1_000 },
  l: { dimension: "volume", factor: 1_000_000 },
  dl: { dimension: "volume", factor: 100_000 },
  cl: { dimension: "volume", factor: 10_000 },
  ml: { dimension: "volume", factor: 1_000 },
  m: { dimension: "length", factor: 1_000 },
};

export function dimensionOf(unit: Unit): Dimension {
  return UNIT_INFO[unit].dimension;
}

export function sameDimension(a: Unit, b: Unit) {
  return dimensionOf(a) === dimensionOf(b);
}

// Base amounts must be safe, non-negative integers
export function isBaseAmount(amount: number) {
  return Number.isSafeInteger(amount) && amount >= 0;
}

export function assertBaseAmount(amount: number) {
  if (!isBaseAmount(amount)) {
    throw new Error(`Quantity must be a non-negative whole number of base units, got ${amount}`);
  }
}

// 0.915 kg → 915000. Throws when the value is finer than the base unit
// (0.0001 g) instead of silently rounding it away.
export function toBase(value: number, unit: Unit): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Quantity must be a non-negative number, got ${value}`);
  }
  const { factor } = UNIT_INFO[unit];
  const scaled = value * factor;
  const amount = Math.round(scaled);
  // Allow float noise from the multiplication (0.915 * 1e6 = 915000.0000000001)
  if (Math.abs(scaled - amount) > 1e-6 * Math.max(1, Math.abs(scaled))) {
    throw new Error(`${value} ${unit} is more precise than the stored resolution`);
  }
  assertBaseAmount(amount);
  return amount;
}

// 915000 base → 0.915 kg. Display only; never store the result.
export function fromBase(amount: number, unit: Unit): number {
  return amount / UNIT_INFO[unit].factor;
}

// Converts between units of the same dimension: 1500 g → 1.5 kg
export function convert(value: number, from: Unit, to: Unit): number {
  if (!sameDimension(from, to)) throw new Error(`Can't convert ${from} to ${to}`);
  return fromBase(toBase(value, from), to);
}
