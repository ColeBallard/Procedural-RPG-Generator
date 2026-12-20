# Contributing

Thanks for looking at Procedural RPG Generator. This is a personal open-source project; small, focused pull requests are the easiest to review.

## Local setup

Follow the setup steps in [README.md](README.md):

1. Python 3.12 virtualenv
2. `pip install -r requirements.txt`
3. `python scripts/install_fantasynames.py`  
   (`fantasynames` is installed with `--no-deps` because its published requirements pin developer tools that fail to build on modern Python)
4. MySQL database
5. `cp .env.example .env` and fill in secrets / DB settings
6. `python -m scripts.app_setup`
7. `python app.py`

Keep real keys and passwords in `.env`. That file is gitignored. Use `.env.example` as the documented template.

## Tests

Run the default suite (no live MySQL or API keys required):

```bash
export DB_HOST=127.0.0.1 DB_USER=test DB_PASS=test DB_NAME=test DB_PORT=3306
pytest -q -m "not llm"
```

Run tests from the repository root with the virtualenv activated.

The suite uses in-memory SQLite. Dummy `DB_*` values only satisfy import-time config in `app.orm`.

Tests marked `@pytest.mark.llm` call the live configured LLM API. They are optional: they skip automatically when no `LLM_API_KEY` (or `GROK_API_KEY` / `XAI_API_KEY` / `OPENROUTER_API_KEY`) is set. To run them:

```bash
pytest -q -m llm
```

Please run `pytest -q -m "not llm"` before opening a pull request. CI runs that same command on pushes to `main` and on pull requests.

## Branch naming

Use one of:

- `feature/<name>` for new behaviour
- `bug/<name>` for fixes
- `security/<name>` for security-related work

Use short, lowercase, hyphenated names, for example `feature/quest-log-filters`.

## Pull requests

- Target `main`
- Keep the change scoped to one concern when you can
- Describe what changed and how you tested it
- Update README / `.env.example` / this file when setup, config, or contributor workflow changes
- Do not commit `.env`, API keys, or other secrets
- Do not add a `LICENSE` file unless the repository owner asks for one

If you are unsure whether an idea fits, open an issue or a draft pull request and ask.
