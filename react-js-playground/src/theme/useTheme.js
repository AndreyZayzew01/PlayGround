import { useEffect, useMemo, useState } from 'react'
import {
  loadThemeMode,
  normalizeThemeMode,
  resolveThemeMode,
  saveThemeMode,
} from './themeStorage.js'

const DARK_QUERY = '(prefers-color-scheme: dark)'

function defaultStorage() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function useTheme(storage = defaultStorage()) {
  const media = useMemo(
    () => typeof window.matchMedia === 'function'
      ? window.matchMedia(DARK_QUERY)
      : null,
    [],
  )
  const [themeMode, setThemeModeState] = useState(() => loadThemeMode(storage))
  const [prefersDark, setPrefersDark] = useState(() => media?.matches ?? true)
  const resolvedTheme = resolveThemeMode(themeMode, prefersDark)

  useEffect(() => {
    if (!media) return undefined

    const onChange = (event) => setPrefersDark(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [media])

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    return () => delete document.documentElement.dataset.theme
  }, [resolvedTheme])

  function setThemeMode(value) {
    const normalized = normalizeThemeMode(value)
    setThemeModeState(normalized)
    saveThemeMode(storage, normalized)
  }

  return { themeMode, resolvedTheme, setThemeMode }
}
