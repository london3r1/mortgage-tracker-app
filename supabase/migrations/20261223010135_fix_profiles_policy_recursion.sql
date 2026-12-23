/*
# Fix profile policy recursion

1. Plain-English explanation
- Password authentication succeeds, but loading the signed-in user's profile fails
  because several profile access rules query `profiles` while PostgreSQL is already
  evaluating access rules for `profiles`.
- The recursive rules prevent the dashboard from opening after sign-in.
- This migration moves the broker-role lookup into a protected database helper,
  so profile policies can check the caller without recursively evaluating the
  same policies.

2. New database function
- `public.current_user_is_broker()` — returns true only when the signed-in user's
  own profile has the BROKER role. It runs with controlled definer privileges and
  has a fixed search path.

3. Modified policies on `profiles`
- Brokers can view client profiles now use the protected helper.
- Brokers can view other broker profiles now use the protected helper.
- Brokers can insert profiles now use the protected helper.
- Existing own-profile read and update rules are preserved.

4. Security changes
- The helper is not callable by anonymous users.
- The helper only returns a boolean and does not expose profile data.
- Row-level security remains enabled on `profiles`.

5. Important notes
- No user records, passwords, or application records are changed.
- This change fixes the post-login profile lookup while preserving the existing
  broker/client visibility model.
*/

CREATE OR REPLACE FUNCTION public.current_user_is_broker()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'BROKER'::user_role
  );
$$;

REVOKE EXECUTE ON FUNCTION public.current_user_is_broker() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_is_broker() TO authenticated;

DROP POLICY IF EXISTS "Brokers can view client profiles" ON public.profiles;
CREATE POLICY "Brokers can view client profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (
  role = 'CLIENT'::user_role
  AND public.current_user_is_broker()
);

DROP POLICY IF EXISTS "Brokers can view other broker profiles" ON public.profiles;
CREATE POLICY "Brokers can view other broker profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (
  role = 'BROKER'::user_role
  AND public.current_user_is_broker()
);

DROP POLICY IF EXISTS "Brokers can insert profiles" ON public.profiles;
CREATE POLICY "Brokers can insert profiles"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (public.current_user_is_broker());
