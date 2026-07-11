# Here are your Instructions

## Local backend

The backend uses MongoDB, Supabase Auth, local filesystem photo storage, and
local AI stubs. It does not require private Emergent packages or services.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env
uvicorn server:app --reload --host 127.0.0.1 --port 8000
```

MongoDB defaults to `mongodb://localhost:27017`. The API process still starts
when MongoDB is unavailable, but database-backed endpoints require it. Set
`SUPABASE_URL` to the URL of the Supabase project used by the frontend before
testing authenticated endpoints. Uploaded photos are stored under
`backend/local_storage` by default.
