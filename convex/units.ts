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
