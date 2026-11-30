/**
 * Approximate city centres, used only to pre-fill the map pin so owners are not forced to type coordinates.
 * These are rounded, hand-entered values, not the output of a geocoder. The form says so and lets owners edit them.
 * Public listings already round coordinates to about 1 km unless the owner opts in to showing the exact spot.
 */
const CENTRES: Record<string, [number, number]> = {
  bengaluru: [12.9716, 77.5946], bangalore: [12.9716, 77.5946], mumbai: [19.076, 72.8777], delhi: [28.6139, 77.209],
  "new delhi": [28.6139, 77.209], hyderabad: [17.385, 78.4867], chennai: [13.0827, 80.2707], kolkata: [22.5726, 88.3639],
  pune: [18.5204, 73.8567], ahmedabad: [23.0225, 72.5714], jaipur: [26.9124, 75.7873], goa: [15.4909, 73.8278],
  panaji: [15.4909, 73.8278], kochi: [9.9312, 76.2673], lucknow: [26.8467, 80.9462], chandigarh: [30.7333, 76.7794],
  indore: [22.7196, 75.8577], gurugram: [28.4595, 77.0266], gurgaon: [28.4595, 77.0266], noida: [28.5355, 77.391],
  mysuru: [12.2958, 76.6394], mysore: [12.2958, 76.6394], coimbatore: [11.0168, 76.9558], nagpur: [21.1458, 79.0882],
  visakhapatnam: [17.6868, 83.2185], bhopal: [23.2599, 77.4126], surat: [21.1702, 72.8311], vadodara: [22.3072, 73.1812],
  thiruvananthapuram: [8.5241, 76.9366], patna: [25.5941, 85.1376],
};

export function cityCentre(city: string): { lat: string; lng: string } | null {
  const c = CENTRES[city.trim().toLowerCase()];
  return c ? { lat: c[0].toFixed(4), lng: c[1].toFixed(4) } : null;
}
