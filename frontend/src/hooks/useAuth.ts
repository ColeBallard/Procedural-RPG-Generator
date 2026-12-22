import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/endpoints'
import { ApiError } from '../api/client'

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: 'Google sign-in was canceled.',
  invalid_state: 'Google sign-in could not be verified. Please try again.',
  missing_code: 'Google sign-in did not return an authorization code.',
  missing_email: 'Google did not provide an email address for this account.',
  unverified_email: 'Google has not verified that email address, so it cannot be used to sign in.',
  account_conflict: 'That Google account is already linked to a different user.',
  oauth_failed: 'Google sign-in failed. Please try again.',
}

function consumeAuthError(): string {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('auth_error')
  if (!code) return ''
  params.delete('auth_error')
  const next = params.toString()
  const url = `${window.location.pathname}${next ? `?${next}` : ''}${window.location.hash}`
  window.history.replaceState({}, '', url)
  return AUTH_ERROR_MESSAGES[code] || 'Google sign-in failed. Please try again.'
}

export function useAuth() {
  const [ready, setReady] = useState(false)
  const [username, setUsername] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [googleEnabled, setGoogleEnabled] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const result = await api.checkAuth()
      setUsername(result.authenticated ? result.username || 'Adventurer' : null)
    } catch {
      setUsername(null)
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => {
    const authError = consumeAuthError()
    if (authError) setError(authError)
    void refresh()
    void api.authProviders()
      .then((providers) => setGoogleEnabled(!!providers.google))
      .catch(() => setGoogleEnabled(false))
  }, [refresh])

  const login = useCallback(async (name: string, password: string, remember: boolean) => {
    setError('')
    try {
      const result = await api.login(name, password, remember)
      setUsername(result.username || name)
      return true
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed.')
      return false
    }
  }, [])

  const signup = useCallback(async (name: string, email: string, password: string) => {
    setError('')
    try {
      const result = await api.signup(name, email, password)
      setUsername(result.username || name)
      return true
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create account.')
      return false
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } finally {
      setUsername(null)
    }
  }, [])

  return { ready, username, error, setError, googleEnabled, login, signup, logout, refresh }
}
