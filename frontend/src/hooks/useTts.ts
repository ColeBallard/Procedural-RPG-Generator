import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/endpoints'
import type { TranscriptEntry, TtsProvider } from '../api/types'

const STORAGE_KEY = 'tts-enabled'

export function useTts(provider: TtsProvider | string, elevenLabsReady: boolean) {
  const [enabled, setEnabledState] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [playingId, setPlayingId] = useState<number | null>(null)
  const queueRef = useRef<Array<{ seedId: number; entry: TranscriptEntry }>>([])
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const cacheRef = useRef<Map<number, string>>(new Map())
  const currentIdRef = useRef<number | null>(null)
  const entriesRef = useRef<Map<number, TranscriptEntry>>(new Map())

  const available =
    provider === 'browser'
      ? typeof window !== 'undefined' && 'speechSynthesis' in window
      : provider === 'elevenlabs'
        ? elevenLabsReady
        : false

  const stop = useCallback(() => {
    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        /* ignore */
      }
    }
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    currentIdRef.current = null
    setPlayingId(null)
    queueRef.current = []
  }, [])

  const setEnabled = useCallback(
    (next: boolean) => {
      setEnabledState(next)
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      } catch {
        /* ignore */
      }
      if (!next) stop()
    },
    [stop],
  )

  const playNow = useCallback(
    async (seedId: number, entry: TranscriptEntry) => {
      currentIdRef.current = entry.id
      setPlayingId(entry.id)
      const finish = () => {
        if (currentIdRef.current === entry.id) {
          currentIdRef.current = null
          setPlayingId(null)
        }
        const next = queueRef.current.shift()
        if (next) void playNow(next.seedId, next.entry)
      }

      if (provider === 'browser') {
        if (!entry.text || !window.speechSynthesis) {
          finish()
          return
        }
        const utterance = new SpeechSynthesisUtterance(entry.text)
        utterance.onend = finish
        utterance.onerror = finish
        window.speechSynthesis.speak(utterance)
        return
      }

      if (provider !== 'elevenlabs') {
        finish()
        return
      }

      try {
        let url = cacheRef.current.get(entry.id)
        if (!url) {
          const blob = await api.ttsAudio(seedId, entry.id)
          url = URL.createObjectURL(blob)
          cacheRef.current.set(entry.id, url)
        }
        const audio = new Audio(url)
        audioRef.current = audio
        audio.addEventListener('ended', finish)
        await audio.play()
      } catch {
        finish()
      }
    },
    [provider],
  )

  const enqueue = useCallback(
    (seedId: number, entry: TranscriptEntry) => {
      if (!enabled || !available) return
      if (entry.kind !== 'narration' && entry.kind !== 'dialogue') return
      entriesRef.current.set(entry.id, entry)
      if (currentIdRef.current === entry.id) return
      if (queueRef.current.some((item) => item.entry.id === entry.id)) return
      if (currentIdRef.current == null) {
        void playNow(seedId, entry)
      } else {
        queueRef.current.push({ seedId, entry })
      }
    },
    [available, enabled, playNow],
  )

  const toggleEntry = useCallback(
    (seedId: number, entry: TranscriptEntry) => {
      if (!available) return
      entriesRef.current.set(entry.id, entry)
      if (currentIdRef.current === entry.id) {
        stop()
        return
      }
      stop()
      void playNow(seedId, entry)
    },
    [available, playNow, stop],
  )

  useEffect(() => () => stop(), [stop])

  return { enabled, setEnabled, available, playingId, enqueue, toggleEntry, stop }
}
