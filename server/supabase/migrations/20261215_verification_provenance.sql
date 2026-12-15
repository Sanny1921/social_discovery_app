-- Keep legacy badge values untrusted, and reserve verification updates for
-- a future server-owned provider integration. Run after 20261209_step1_core_schema.sql.
BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'unverified'
  CHECK (verification_status IN ('unverified', 'pending', 'verified', 'failed'));

UPDATE public.profiles SET is_verified = false WHERE is_verified IS TRUE;

-- Preserve user-owned profile creation and updates; never allow direct writes
-- of trust metadata via the public Data API.
REVOKE INSERT, UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT INSERT (id, display_name, date_of_birth, gender, bio, occupation, education,
              relationship_goal, avatar_path, intents, location_name, updated_at)
  ON public.profiles TO authenticated;
GRANT UPDATE (display_name, date_of_birth, gender, bio, occupation, education,
              relationship_goal, avatar_path, intents, location_name, updated_at)
  ON public.profiles TO authenticated;

COMMIT;
