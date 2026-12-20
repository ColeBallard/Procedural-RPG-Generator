import os

import uvicorn

from app import createApp

app = createApp()

if __name__ == '__main__':
    port = int(os.environ.get("PORT", 5000))
    # Bind loopback only when an explicit development flag is set so a
    # debug reload is never reachable from the network. Production and
    # unspecified environments bind 0.0.0.0 for PaaS port mapping.
    env_name = (os.environ.get("APP_ENV") or os.environ.get("FLASK_ENV") or "").lower()
    debug = env_name == "development"
    host = '127.0.0.1' if debug else '0.0.0.0'
    uvicorn.run("app:createApp", factory=True, host=host, port=port, reload=debug)
