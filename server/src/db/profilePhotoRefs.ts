export const MANAGED_PHOTO_PATTERN = /^\/api\/profile\/photos\/([a-f0-9-]{36})\/content$/i;

export function managedPhotoId(ref: string): string | null {
  return MANAGED_PHOTO_PATTERN.exec(ref)?.[1] ?? null;
}

export function isProfilePhotoRef(ref: unknown): ref is string {
  if (typeof ref !== 'string') return false;
  if (managedPhotoId(ref)) return true;
  try {
    const url = new URL(ref);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}
