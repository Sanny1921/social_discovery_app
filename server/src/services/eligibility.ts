/** Strict Gregorian birthday and age. UTC prevents clients choosing their eligibility timezone. */
export function getAge(dateOfBirth: unknown, now = new Date()): number | null {
  if (typeof dateOfBirth !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null;
  const parsed = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateOfBirth) return null;
  const today = now.toISOString().slice(0, 10);
  if (dateOfBirth > today || parsed.getUTCFullYear() < 1900) return null;
  const years = now.getUTCFullYear() - parsed.getUTCFullYear();
  return years - (today.slice(5) < dateOfBirth.slice(5) ? 1 : 0);
}

export function isAdult(dateOfBirth: unknown): boolean {
  const age = getAge(dateOfBirth);
  return age !== null && age >= 18;
}
