export const DISCOVERY_INTENTS = [
  { id: 'friendship', name: 'Friendship' },
  { id: 'someone_to_talk_to', name: 'Someone to Talk To' },
  { id: 'gaming_partner', name: 'Gaming Partner' },
  { id: 'study_partner', name: 'Study Partner' },
  { id: 'activity_partner', name: 'Activity Partner' },
  { id: 'dating', name: 'Dating' },
  { id: 'networking', name: 'Networking' },
] as const;

const key = (s: string) => s.trim().toLowerCase().replace(/[-\s]+/g, '_');
export function normalizeIntent(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = key(value);
  if (normalized === 'friends') return 'Friendship';
  if (normalized === 'just_talking' || normalized === 'talk') return 'Someone to Talk To';
  return DISCOVERY_INTENTS.find((option) => option.id === normalized || key(option.name) === normalized)?.name;
}
