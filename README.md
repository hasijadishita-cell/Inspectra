# Here are your Instructions

## Local backend

The backend uses Supabase Auth and Postgres, local filesystem photo storage,
and local AI stubs. It does not require MongoDB, private Emergent packages, or
private services.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env
uvicorn server:app --reload --host 127.0.0.1 --port 8000
```

Apply `supabase/migrations/20260711000000_inspectra_postgres.sql` to the local or
hosted Supabase project, then set `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`. Never expose the service-role key
to the frontend. Uploaded photos are stored under `backend/local_storage` by
default.
