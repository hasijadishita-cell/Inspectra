# Inspectra

Inspectra uses a React/CRACO frontend, FastAPI backend, and Supabase Auth and
Postgres. Local development requires Node.js 22.20.0, Yarn Classic 1.22.x, and
Python 3.

## Local setup from a fresh clone

1. Clone the repository and enter it:

   ```bash
   git clone https://github.com/hasijadishita-cell/Inspectra.git
   cd Inspectra
   ```

2. Select the repository's Node version:

   ```bash
   cd frontend
   nvm use
   cd ..
   ```

3. Create the local environment files:

   ```bash
   cp frontend/.env.example frontend/.env
   cp backend/.env.example backend/.env
   ```

4. Edit both `.env` files:

   - `frontend/.env` uses the browser-safe Supabase **anon/publishable key**.
   - `backend/.env` uses the secret Supabase **service-role key**. Never put
     this key in the frontend or commit it.
   - Keep `REACT_APP_API_URL=http://127.0.0.1:8000/api` for local development.

5. Install everything with one command:

   ```bash
   bash scripts/setup.sh
   ```

6. Start the frontend and backend together:

   ```bash
   bash scripts/dev.sh
   ```

The backend runs at `http://127.0.0.1:8000`, the API is under `/api`, and the
frontend runs at `http://localhost:3000`. Press Ctrl+C to stop both processes.

## Supabase database migration

The schema is in
`supabase/migrations/20260711000000_inspectra_postgres.sql`. It creates the
users, inspections, photos, chat sessions, and chat messages tables with foreign
keys and indexes. RLS is enabled without browser policies: browser clients are
denied direct table access, while the backend uses the server-only service-role
key.

To apply it without an automated destructive step:

1. Open your Supabase project and go to **SQL Editor**.
2. Create a new query.
3. Paste the complete migration file contents.
4. Review the SQL and click **Run**.
5. Confirm these tables in **Table Editor**: `inspectra_users`,
   `inspectra_inspections`, `inspectra_photos`, `inspectra_chat_sessions`, and
   `inspectra_chat_messages`.

## Individual services

```bash
bash scripts/start-backend.sh
bash scripts/start-frontend.sh
```

## Troubleshooting

- **`craco: command not found`** — run `bash scripts/setup.sh`. It installs the
  locked frontend dependencies with Yarn Classic.
- **Missing Supabase URL/key** — copy both `.env.example` files, add the correct
  values, and restart the services. The frontend needs the anon/publishable key;
  the backend needs the service-role key.
- **`401 Not authenticated`** — sign in again and confirm the browser has an
  active Supabase session. Protected requests send its access token as
  `Authorization: Bearer <access_token>`.
- **Frontend requests go to `localhost:3000`** — set
  `REACT_APP_API_URL=http://127.0.0.1:8000/api` in `frontend/.env`, then restart
  React. CRA reads environment variables only at startup.
- **Missing Python virtual environment** — run `bash scripts/setup.sh`; it
  creates `backend/.venv` automatically.
