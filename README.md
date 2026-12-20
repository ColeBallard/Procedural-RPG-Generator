# Procedural RPG Generator

A personal Flask app for playing a procedurally generated, text-based RPG. Worlds, characters, quests, and turns are generated with **Grok (xAI)**. Optional **ElevenLabs** text-to-speech can narrate transcript lines.

This is a hobby open-source project. Clone it, run it locally, and send a pull request if you want to help. See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow.

## Features

- **Accounts**: sign up, sign in, stay signed in, and keep each player's worlds private
- **Procedural world building**: Grok generates locations, geography, NPCs, items, skills, statuses, quests, and relationships for a new seed
- **Arbiter + dice**: before narration, the Arbiter rules whether an action needs a check, then a D&D-flavoured dice engine resolves it
- **Turn loop**: free-form actions, transcript history, suggestions, and an in-world clock
- **Scenarios**: structured battle, dialogue, and trade encounters that temporarily replace the free-form turn loop
- **LLM-coached battle tactics**: combat can propose attack / defend / flee lines and adjudicate the player's declared move
- **Location travel**: move between settlements and sub-locations; travel time advances the world clock
- **Autonomous world events**: off-screen incidents and rumours tick forward while you play
- **Character, world, and quest management**: stats, inventory, skills, statuses, relationships, map, and quest tracking
- **Grok model settings**: choose the min/max Grok models used for cheaper vs. heavier calls
- **Optional ElevenLabs TTS**: bind a key in the UI (or set `ELEVENLABS_API_KEY` in local development) to hear transcript lines

Narrative generation talks to `https://api.x.ai/v1`. A valid xAI key (starts with `xai-`) is required to play. You can paste it in the in-app API Keys menu. In non-production, `GROK_API_KEY` in `.env` is also accepted as a developer convenience.

## Requirements

- Python 3.12
- MySQL (the app stores users, seeds, and world state there)
- An [xAI API key](https://console.x.ai) for actually playing
- Optional: an [ElevenLabs API key](https://elevenlabs.io) for TTS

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
```

`fantasynames` is installed separately with `--no-deps` because its published `install_requires` pins old developer tools (`mypy<0.813` and friends). Those pins pull `typed-ast`, which fails to build on modern Python. The helper installs `fantasynames==0.1.2` without that broken chain. The package is used when seeding the name library.

### 3. Create a MySQL database

```sql
CREATE DATABASE procedural_rpg CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'rpg'@'localhost' IDENTIFIED BY 'change-me';
GRANT ALL PRIVILEGES ON procedural_rpg.* TO 'rpg'@'localhost';
FLUSH PRIVILEGES;
```

### 4. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` and set at least:

- `SECRET_KEY` — a long random string
- `DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME`, `DB_PORT`
- `GROK_API_KEY` — optional for local play if you prefer to paste the key in the UI; required for live `@pytest.mark.llm` tests

See `.env.example` for the full list, including session, seeding, and migration flags.

### 5. Initialize and run

```bash
python -m scripts.app_setup
python app.py
```

`scripts.app_setup` creates tables, applies idempotent schema extras, and seeds `NameLibrary` when it is empty. The Flask app also creates missing tables on startup.

Open [http://127.0.0.1:5000](http://127.0.0.1:5000). With `FLASK_ENV=development`, the debug server binds to loopback only.

For an existing database that predates a feature, the SQL files in `database/` are the historical migrations. Fresh installs can rely on `app_setup` / `create_all`.

## Tests

The default suite uses in-memory SQLite and does not need MySQL or API keys. Dummy `DB_*` values are enough for import-time config:

```bash
export DB_HOST=127.0.0.1 DB_USER=test DB_PASS=test DB_NAME=test DB_PORT=3306
pytest -q -m "not llm"
```

Run that from the repository root with the virtualenv activated.

Tests marked `@pytest.mark.llm` call the live Grok API. They are optional and skip automatically when `GROK_API_KEY` (or `XAI_API_KEY`) is unset:

```bash
pytest -q -m llm
```

## Contributing

Bug reports, small fixes, and feature work are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Contact

[Cole Ballard](https://github.com/ColeBallard/coleballard.github.io/blob/main/README.md)
