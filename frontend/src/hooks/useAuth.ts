import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/endpoints'
import { ApiError } from '../api/client'

export function useAuth() {
  const [ready, setReady] = useState(false)
  const [username, setUsername] = useState<string | null>(null)
  const [error, setError] = useState('')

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
    void refresh()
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

  return { ready, username, error, setError, login, signup, logout, refresh }
}
