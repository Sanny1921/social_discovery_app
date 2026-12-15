export interface Coordinates { latitude: number; longitude: number }
export type LocationSource = 'gps' | 'manual';
export const DISCOVERY_RADII = [5, 10, 25, 50] as const;
export const DEFAULT_RADIUS = DISCOVERY_RADII[0];
export const MAX_LOCATION_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function parseCoordinates(latitude: unknown, longitude: unknown): Coordinates | null {
  if (typeof latitude !== 'number' || !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      typeof longitude !== 'number' || !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

export function freshCoordinates(location?: { latitude?: number; longitude?: number; updatedAt: string } | null, now = Date.now()): Coordinates | null {
  if (!location) return null;
  const time = Date.parse(location.updatedAt);
  if (!Number.isFinite(time) || time > now || now - time > MAX_LOCATION_AGE_MS) return null;
  return parseCoordinates(location.latitude, location.longitude);
}

export function distanceKm(a: Coordinates, b: Coordinates): number {
  const rad = (degrees: number) => degrees * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

// Expose buckets, not exact point-to-point distances that can be combined to infer coordinates.
export function privateDistanceLabel(distance: number): string {
  if (distance < 1) return 'Within 1 km';
  const band = distance <= 5 ? 5 : distance <= 10 ? 10 : distance <= 25 ? 25 : 50;
  return `Within ${band} km`;
}
