# Project memory

## Product intent & audience

- Mortgage tracker app (GitHub: london3r1/mortgage-tracker-app, Vite + React) for tracking mortgage applications with role-based dashboards.
- Roles: admin, broker, client. Admin/broker dashboards manage applications, statuses, notes, and broker accounts; clients view their application status timelines.

## Brand personality & voice

- Not yet inferred; no explicit brand guidance given so far.

## Visual design & UX direction

- Standard app shell with a Header component; Header originally received theme props (removed in recent refactor).
- Dashboard pages show loading states and support data reload callbacks.
- No strong aesthetic preferences expressed yet; don't invent them.

## Decisions, constraints & rationale

- Authentication is Supabase-based. A prior half-migration left the login page checking passwords against hardcoded demo users; this was fixed so sign-in and registration go through real Supabase auth.
- Database was reachable but empty; seeded six accounts (admin, two brokers, three clients) and three demo mortgage applications with full status-history timelines.
- A database trigger now creates a user profile row on account creation (auth flow expects profiles; roles/flags set via trigger).
- Admin/broker actions (new applications, status changes, notes, broker management) persist to the database via a data layer; App.tsx loads real users/applications and passes them down.
- Two server (edge) functions handle account creation/removal safely. "Remove Broker" permanently deletes the user's account and sign-in — destructive action to keep in mind.
- Auth credentials for accounts exist in the database with proper hashing; never store or echo passwords/tokens in memory or code — use secure storage and instruct users to keep credentials out of the repo.
- User should manually verify sign-in flows in the running app; runtime click-through testing wasn't possible in this environment.

## Open questions & assumptions

- Exact intended role permissions and broker/client workflows beyond the seeded demo flows.
- Whether seeded demo accounts/data should be removed or replaced before production use.
- Assumption: Supabase remains the sole auth and data backend; no alternative providers discussed.
- Unverified: full end-to-end behavior of sign-up, profile-trigger creation, and delete-broker flows in the running app.