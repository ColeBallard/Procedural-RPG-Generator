interface Props {
  username: string
  llmReady: boolean
  canResume: boolean
  onNewGame: () => void
  onLoadGame: () => void
  onResume: () => void
  onSettings: () => void
}

export function MainMenu({ username, llmReady, canResume, onNewGame, onLoadGame, onResume, onSettings }: Props) {
  return (
    <div className="menu-wrap">
      <div className="menu-card" style={{ padding: '1.5rem' }}>
        <p className="muted">Welcome, {username}.</p>
        <h2>Main Menu</h2>
        {!llmReady && (
          <div className="error-banner">
            Configure an AI provider in Settings before starting a game. Local Ollama and LM Studio can run with no API key.
          </div>
        )}
        <div className="menu-grid">
          {canResume && (
            <button className="menu-tile" onClick={onResume} disabled={!llmReady}>
              <strong>Resume Game</strong>
              <span className="muted">Return to the last seed you opened.</span>
            </button>
          )}
          <button className="menu-tile" onClick={onNewGame} disabled={!llmReady}>
            <strong>New Game</strong>
            <span className="muted">Name a hero and let the world assemble itself.</span>
          </button>
          <button className="menu-tile" onClick={onLoadGame} disabled={!llmReady}>
            <strong>Load Game</strong>
            <span className="muted">Open a saved seed from your chronicle.</span>
          </button>
          <button className="menu-tile" onClick={onSettings}>
            <strong>Settings</strong>
            <span className="muted">AI provider, models, keys, and text-to-speech.</span>
          </button>
        </div>
      </div>
    </div>
  )
}
