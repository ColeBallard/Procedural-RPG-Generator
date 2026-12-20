"""Register FastAPI routers that expose the existing game API."""
from app.routers import auth, game, pages, providers, scenarios, tts, world


def register_routers(app):
    app.include_router(pages.router)
    app.include_router(auth.router)
    app.include_router(world.router)
    app.include_router(game.router)
    app.include_router(scenarios.router)
    app.include_router(providers.router)
    app.include_router(tts.router)
