// REST and Socket.IO share the same exact browser origin policy. Native
// clients do not send an Origin header; their requests still require auth.
export function allowsBrowserOrigin(origin: string | undefined, configuredOrigins: string): boolean {
  if (origin === undefined) return true;
  if (origin === 'null' || !origin) return false;
  const origins = configuredOrigins.split(',').map((item) => item.trim());
  if (process.env.NODE_ENV !== 'production' && origins.includes('*')) return true;
  try {
    const url = new URL(origin);
    if (!['http:', 'https:'].includes(url.protocol) || origin !== url.origin) return false;
    if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') return false;
    return origins.includes(url.origin);
  } catch {
    return false;
  }
}
