-- The Express API owns discovery. Do not expose complete contact/location
-- profile records as an alternative discovery feed through the Data API.
-- No records are dropped. Run only after the core Supabase schema migration.
BEGIN;
DROP POLICY IF EXISTS "Public profiles are readable by authenticated users" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = id);
REVOKE SELECT ON public.profiles FROM PUBLIC, anon;
COMMIT;
