# Supabase Auth testing playbook

## Required configuration

- Frontend: `REACT_APP_SUPABASE_URL`, `REACT_APP_SUPABASE_ANON_KEY`, and `REACT_APP_BACKEND_URL`
- Backend: matching `SUPABASE_URL` and a server-only `SUPABASE_SERVICE_ROLE_KEY`
- Supabase URL configuration: allow the deployed and local origins, including `/auth/callback` and `/reset-password`
- Supabase Google provider: enabled with valid Google OAuth credentials

## Manual test steps

1. Create an account with email and password. If email confirmation is enabled, confirm the email and verify `/auth/callback` redirects to `/app`.
2. Sign out, sign in with the same email and password, then refresh `/app`; the session should persist.
3. Sign out and use **Continue with Google**. Verify the Supabase OAuth callback returns through `/auth/callback` to `/app`.
4. From `/forgot-password`, request a reset email. Open the link, set a new password on `/reset-password`, and verify the app signs out.
5. Sign in with the new password.
6. Verify protected API features, photos, PDF export, and the streaming assistant while signed in.
7. Sign out and verify protected routes redirect to `/login`.
