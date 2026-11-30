export interface RoommatePrefs {
  budgetMin: number;
  budgetMax: number;
  city: string;
  smoking: "yes" | "no" | "outside";
  food: "veg" | "nonveg" | "any";
  sleep: "early" | "late" | "flexible";
  sharing: "single" | "double" | "any";
  moveIn: Date;
}

const W = { budget: 30, city: 20, smoking: 20, food: 10, sleep: 10, sharing: 5, moveIn: 5 } as const;

/** 0–100 based only on user-selected preferences. City mismatch is a hard zero. */
export function compatibility(a: RoommatePrefs, b: RoommatePrefs): number {
  if (a.city.trim().toLowerCase() !== b.city.trim().toLowerCase()) return 0;
  let s = W.city;

  const lo = Math.max(a.budgetMin, b.budgetMin);
  const hi = Math.min(a.budgetMax, b.budgetMax);
  if (hi >= lo) {
    const span = Math.max(a.budgetMax - a.budgetMin, b.budgetMax - b.budgetMin, 1);
    s += W.budget * Math.min(1, (hi - lo + 1) / span);
  }

  if (a.smoking === b.smoking) s += W.smoking;
  else if (a.smoking !== "yes" && b.smoking !== "yes") s += W.smoking / 2;

  if (a.food === b.food || a.food === "any" || b.food === "any") s += W.food;
  if (a.sleep === b.sleep || a.sleep === "flexible" || b.sleep === "flexible") s += W.sleep;
  if (a.sharing === b.sharing || a.sharing === "any" || b.sharing === "any") s += W.sharing;

  const days = Math.abs(a.moveIn.getTime() - b.moveIn.getTime()) / 86_400_000;
  if (days <= 30) s += W.moveIn * (1 - days / 30);

  return Math.round(s);
}
