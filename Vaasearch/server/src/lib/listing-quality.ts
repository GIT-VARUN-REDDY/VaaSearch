export interface QualityInput {
  title: string;
  description: string;
  photoCount: number;
  hasFloorPlan: boolean;
  amenityCount: number;
  hasLocation: boolean;
  hasPrice: boolean;
}

/** Transparent heuristic score. Returns the reasons so owners know what to fix. */
export function listingQuality(i: QualityInput) {
  const checks: Array<[boolean, number, string]> = [
    [i.title.trim().length >= 15, 10, "Use a descriptive title (15+ characters)"],
    [i.description.trim().length >= 200, 20, "Write a description of at least 200 characters"],
    [i.photoCount >= 5, 30, "Add at least 5 photos"],
    [i.photoCount >= 1, 10, "Add at least one photo"],
    [i.hasFloorPlan, 10, "Upload a floor plan"],
    [i.amenityCount >= 3, 10, "List at least 3 amenities"],
    [i.hasLocation, 5, "Set an exact map location"],
    [i.hasPrice, 5, "Set a price"],
  ];
  const score = checks.reduce((s, [ok, pts]) => s + (ok ? pts : 0), 0);
  return { score, suggestions: checks.filter(([ok]) => !ok).map(([, , msg]) => msg) };
}
