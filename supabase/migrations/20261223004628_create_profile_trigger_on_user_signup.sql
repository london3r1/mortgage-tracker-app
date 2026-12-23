/*
# Auto-create user profile on sign-up

1. Plain-English explanation
- The app reads user details (name, role, company, admin flags) from the `profiles` table.
- Until now, creating a login account did NOT create a matching row in `profiles`,
  so the app could not load any user details after signing in.
- This migration adds a trigger: whenever a new account is created in the
  authentication system, a matching profile row is created automatically using
  the details the user provided at sign-up (name, role, company, flags).

2. New functions
- `handle_new_user()` — runs automatically after each new account creation.
  It reads `name`, `role`, `contact_number`, `current_address`, `company_name`,
  `is_admin`, `is_team_manager`, `is_broker_admin` from the sign-up metadata
  and inserts the corresponding `profiles` row. Role defaults to CLIENT when absent.

3. Modified tables
- `profiles` — no schema change; new rows are now created automatically.
- `auth.users` — a new trigger `on_auth_user_created` attached to inserts.

4. Security changes
- The function is SECURITY DEFINER so it can write the profile row for the new
  user (row level security on `profiles` blocks self-inserts at sign-up time).
- EXECUTE on the function is revoked from `public` and `anon` so it can only be
  invoked by the trigger.
- No data is exposed; the function only inserts a row for the newly created user.
*/

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id, name, email, role,
    contact_number, current_address, company_name,
    is_admin, is_team_manager, is_broker_admin
  )
  VALUES (
    new.id,
    COALESCE(NULLIF(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1)),
    new.email,
    COALESCE(NULLIF(new.raw_user_meta_data->>'role', '')::user_role, 'CLIENT'::user_role),
    new.raw_user_meta_data->>'contact_number',
    new.raw_user_meta_data->>'current_address',
    new.raw_user_meta_data->>'company_name',
    COALESCE((new.raw_user_meta_data->>'is_admin')::boolean, false),
    COALESCE((new.raw_user_meta_data->>'is_team_manager')::boolean, false),
    COALESCE((new.raw_user_meta_data->>'is_broker_admin')::boolean, false)
  );
  RETURN new;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();
