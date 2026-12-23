# Procedural RPG Generator

A personal FastAPI app for playing a procedurally generated, text-based RPG. Worlds, characters, quests, and turns are generated through any **OpenAI-compatible** AI provider, including OpenRouter, local models (Ollama, LM Studio), OpenAI, xAI, or a custom endpoint. Text-to-speech is optional: disable it, use the browser's Web Speech API, or connect ElevenLabs.

This is a hobby open-source project. Clone it, run it locally, and send a pull request if you want to help. See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow.

## Features

- **Accounts**: sign up, sign in, stay signed in, and keep each player's worlds private. Optional Google sign-in can be enabled with OAuth credentials
- **Bring your own AI**: per-user provider, base URL, model tiers, and API key
- **Procedural world building**: the configured model generates locations, geography, NPCs, items, skills, statuses, quests, and relationships for a new seed
- **Arbiter + dice**: before narration, the Arbiter rules whether an action needs a check, then a D&D-flavoured dice engine resolves it
- **Turn loop**: free-form actions, transcript history, suggestions, and an in-world clock
- **Scenarios**: structured battle, dialogue, and trade encounters that temporarily replace the free-form turn loop
- **LLM-coached battle tactics**: combat can propose attack / defend / flee lines and adjudicate the player's declared move
- **Location travel**: move between settlements and sub-locations; travel time advances the world clock
- **Autonomous world events**: off-screen incidents and rumours tick forward while you play
- **Character, world, and quest management**: stats, inventory, skills, statuses, relationships, map, and quest tracking
- **Optional TTS**: disabled by default; browser speech needs no key; ElevenLabs remains available

Narrative generation talks to an OpenAI-compatible `/v1/chat/completions` endpoint. Local runtimes can run with no API key. Cloud providers need a key pasted in the in-app API Keys menu. Each signed-in player stores their own provider settings; one user cannot change another user's models.

## Requirements

- Python 3.12
- Node.js 22+ (for the React frontend)
- SQLite by default for local development (`instance/rpg.db`). MySQL is optional and used when `DATABASE_URL` or the `DB_*` variables are set.
- One of:
  - An [OpenRouter](https://openrouter.ai) key (including free-tier models)
  - A local [Ollama](https://ollama.com) or [LM Studio](https://lmstudio.ai) server
  - An OpenAI, xAI, or other OpenAI-compatible key + base URL
- Optional: an [ElevenLabs API key](https://elevenlabs.io) for hosted TTS

## Local development

### 1. Clone and create a virtualenv

```bash
git clone https://github.com/ColeBallard/Procedural-RPG-Generator.git
cd Procedural-RPG-Generator

python3.12 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
python scripts/install_fantasynames.py

cd frontend
npm ci
cd ..
```

`fantasynames` is installed separately with `--no-deps` because its published `install_requires` pins old developer tools (`mypy<0.813` and friends). Those pins pull `typed-ast`, which fails to build on modern Python. The helper installs `fantasynames==0.1.2` without that broken chain. The package is used when seeding the name library.

### 3. Database

Local development uses SQLite automatically. The first `python app.py` or `python -m scripts.app_setup` creates `instance/rpg.db`.

To use MySQL instead:

```sql
CREATE DATABASE procedural_rpg CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'rpg'@'localhost' IDENTIFIED BY 'change-me';
GRANT ALL PRIVILEGES ON procedural_rpg.* TO 'rpg'@'localhost';
FLUSH PRIVILEGES;
```

Then set `DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME`, and `DB_PORT`, or set `DATABASE_URL=mysql+pymysql://...`. Heroku JawsDB provides `JAWSDB_URL` as `mysql://...`; the app reads that variable when `DATABASE_URL` is unset and rewrites the scheme to `mysql+pymysql://`.

### 4. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` and set at least:

- `SECRET_KEY` — a long random string
- `LLM_PROVIDER` — `openrouter`, `ollama`, `lmstudio`, `openai`, `xai`, or `custom`
- Optional: `DATABASE_URL` or the MySQL `DB_*` variables

Provider examples:

```bash
# OpenRouter (free-tier models available)
LLM_PROVIDER=openrouter
LLM_API_KEY=sk-or-...
LLM_MODEL=openrouter/free

# Local Ollama, no API key
LLM_PROVIDER=ollama
LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=llama3.2

# Local LM Studio, no API key
LLM_PROVIDER=lmstudio
LLM_BASE_URL=http://localhost:1234/v1
LLM_MODEL=local-model

# Any other OpenAI-compatible server
LLM_PROVIDER=custom
LLM_BASE_URL=http://127.0.0.1:8080/v1
LLM_MODEL=my-model
LLM_API_KEY=   # optional if the server does not require one
```

`ALLOW_DEV_KEY_FALLBACK` is off by default. Set it to `1` only on a trusted local machine if you want the server's env keys to fill in when a player has not saved their own. A key saved in the UI still wins.

See `.env.example` for the full list, including TTS, session, seeding, and migration flags.

### Optional Google sign-in

Google OAuth is off unless both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. With those values blank, the app keeps username/email + password auth and hides the Google button.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Configure the OAuth consent screen (External is fine for local testing). Add your Google account as a test user if the app is still in testing.
3. Create an OAuth client ID of type **Web application**.
4. Add these authorized redirect URIs:
   - `http://localhost:5000/auth/google/callback`
   - `http://127.0.0.1:5000/auth/google/callback`
   - `http://localhost:5173/auth/google/callback`
5. Put the client ID and secret in `.env`:

```bash
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
# Optional. When unset, the app uses {origin}/auth/google/callback from the
# incoming request, including X-Forwarded-Proto / X-Forwarded-Host behind a proxy.
GOOGLE_REDIRECT_URI=
```

Restart the API after changing `.env`. The login screen then shows **Continue with Google**. If you use the Vite dev server, register the `5173` callback and either leave `GOOGLE_REDIRECT_URI` unset (Vite forwards the original host) or set it to `http://localhost:5173/auth/google/callback`.

Existing databases pick up `Users.google_id` on startup when `AUTO_MIGRATE=1`. You can also apply `database/migration_add_google_oauth.sql` by hand.

### 5. Initialize and run

```bash
python -m scripts.app_setup
python app.py
```

`scripts.app_setup` creates tables, applies the same idempotent schema extras as app boot, and seeds `NameLibrary` when it is empty. The FastAPI app also creates missing tables on startup. On MySQL, both paths first convert leftover signed `INT` `id` / `*_id` columns to `INT UNSIGNED` so new foreign keys match the ORM (legacy JawsDB databases otherwise fail with errno 3780). SQLite and fresh MySQL installs are unchanged. The same conversion is available as `database/migration_make_ids_unsigned.sql` if you prefer to apply it by hand.

For frontend work, run the API and the Vite dev server in two terminals:

```bash
# terminal 1 — FastAPI
python app.py

# terminal 2 — React
cd frontend
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Vite proxies `/auth`, `/api`, and the world-building routes to FastAPI on port 5000.

To serve the production SPA from FastAPI:

```bash
cd frontend
npm run build
cd ..
python app.py
```

Then open [http://127.0.0.1:5000](http://127.0.0.1:5000). Interactive API docs stay at [http://127.0.0.1:5000/docs](http://127.0.0.1:5000/docs). With `APP_ENV=development` (or `FLASK_ENV=development`), the server binds to loopback only.

After signing in, open **Settings** to pick a provider and models, and to save an API key if the provider needs one. For TTS, choose Disabled, Browser speech, or ElevenLabs.

For an existing database that predates a feature, the SQL files in `database/` are the historical migrations. Fresh installs can rely on `app_setup` / `create_all`. Existing deployments can apply `database/migration_add_user_settings.sql` and `database/migration_add_google_oauth.sql`.

## Heroku

Use the `heroku-26` stack with the Node.js buildpack before the Python buildpack so the React app is built first:

```bash
heroku buildpacks:clear
heroku buildpacks:add --index 1 heroku/nodejs
heroku buildpacks:add --index 2 heroku/python
heroku stack:set heroku-26
```

The root `package.json` pins Node 22 and runs `heroku-postbuild` (`cd frontend && npm ci --include=dev && npm run build`). `--include=dev` is required because Heroku sets `NODE_ENV=production` during the Node.js build, which would otherwise skip `typescript` and `vite`. FastAPI then serves `frontend/dist`. Attach JawsDB MySQL; `JAWSDB_URL` is enough for the release-phase `python -m scripts.app_setup` and the web dyno. Set `SECRET_KEY` (and `SESSION_COOKIE_SECURE=1` behind HTTPS).

## Tests

The default suite uses in-memory SQLite and does not need MySQL, dummy `DB_*` values, or API keys. MySQL signed-to-unsigned migration tests run when `MYSQL_TEST_URL` points at a disposable MySQL database:

```bash
pytest -q -m "not llm"
```

Run that from the repository root with the virtualenv activated.

Tests marked `@pytest.mark.llm` call the live configured LLM API. They are optional and skip automatically when no `LLM_API_KEY` / `GROK_API_KEY` / `XAI_API_KEY` / `OPENROUTER_API_KEY` is set:

```bash
pytest -q -m llm
```

## Contributing

Bug reports, small fixes, and feature work are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Contact

[Cole Ballard](https://github.com/ColeBallard/coleballard.github.io/blob/main/README.md)
