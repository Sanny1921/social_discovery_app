/**
 * Location helpers.
 *
 * The backend returns a user's location as an object ({ name, latitude, longitude }),
 * while older parts of the app (and previously cached profiles) use a plain string.
 * Screens must never render the raw object: use getLocationName / formatLocationName
 * for display, and getLocationCoordinates when GPS coordinates are needed.
 */

export interface LocationObject {
  name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

/** A location as it may arrive from the API, the cache, or legacy code. */
export type LocationValue = string | LocationObject | null | undefined;

/**
 * Extracts the display name from any supported location shape.
 * Returns '' for missing, empty, or malformed values.
 */
export const getLocationName = (location: LocationValue): string => {
  if (typeof location === 'string') {
    return location.trim();
  }
  if (location && typeof location === 'object' && typeof location.name === 'string') {
    return location.name.trim();
  }
  return '';
};

/**
 * Location name safe to render as a React child. Falls back to
 * "Location unavailable" when there is no usable name.
 */
export const formatLocationName = (
  location: LocationValue,
  fallback: string = 'Location unavailable'
): string => {
  return getLocationName(location) || fallback;
};

/**
 * Extracts GPS coordinates from an object location, preserving them for
 * geolocation, nearby-user discovery and distance calculation.
 * Returns null when coordinates are missing or malformed.
 */
export const getLocationCoordinates = (
  location: LocationValue
): { latitude: number; longitude: number } | null => {
  if (location && typeof location === 'object') {
    const { latitude, longitude } = location;
    if (
      typeof latitude === 'number' &&
      typeof longitude === 'number' &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude)
    ) {
      return { latitude, longitude };
    }
  }
  return null;
};
