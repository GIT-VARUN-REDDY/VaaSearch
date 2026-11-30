import { badRequest } from "../utils/errors.js";

export interface AttrDef {
  key: string;
  label: string;
  type: string;
  options?: string[];
  required?: boolean;
}

/** Validates category-specific listing attributes against the category's schema. */
export function validateAttributes(defs: AttrDef[], values: Record<string, unknown>): void {
  const known = new Set(defs.map((d) => d.key));
  const unknown = Object.keys(values).filter((k) => !known.has(k));
  if (unknown.length) throw badRequest(`Unknown attributes: ${unknown.join(", ")}`);

  for (const d of defs) {
    const v = values[d.key];
    if (v === undefined || v === null || v === "") {
      if (d.required) throw badRequest(`${d.label} is required`);
      continue;
    }
    const bad = (why: string) => badRequest(`${d.label} ${why}`);
    if (d.type === "number" && (typeof v !== "number" || !Number.isFinite(v))) throw bad("must be a number");
    if (d.type === "boolean" && typeof v !== "boolean") throw bad("must be true or false");
    if (d.type === "text" && typeof v !== "string") throw bad("must be text");
    if (d.type === "select" && !(typeof v === "string" && d.options?.includes(v))) throw bad("must be one of the listed options");
    if (d.type === "date" && Number.isNaN(Date.parse(String(v)))) throw bad("must be a valid date");
  }
}
