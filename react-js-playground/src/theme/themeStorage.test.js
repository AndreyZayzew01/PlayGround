import { describe, expect, it, vi } from 'vitest'
import {
  THEME_STORAGE_KEY,
  loadThemeMode,
  normalizeThemeMode,
  resolveThemeMode,
  saveThemeMode,
} from './themeStorage.js'

describe('themeStorage', () => {
  it.each(['system', 'light', 'dark'])('accepts %s', (mode) => {
    expect(normalizeThemeMode(mode)).toBe(mode)
  })

  it('falls back to system for missing or invalid values', () => {
    expect(normalizeThemeMode(null)).toBe('system')
    expect(normalizeThemeMode('sepia')).toBe('system')
  })

  it('loads and saves through a dedicated key', () => {
    const storage = { getItem: vi.fn(() => 'light'), setItem: vi.fn() }

    expect(loadThemeMode(storage)).toBe('light')
    expect(saveThemeMode(storage, 'dark')).toBe(true)
    expect(storage.getItem).toHaveBeenCalledWith(THEME_STORAGE_KEY)
    expect(storage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'dark')
  })

  it('survives unavailable storage', () => {
    const storage = {
      getItem: vi.fn(() => {
        throw new Error('blocked')
      }),
      setItem: vi.fn(() => {
        throw new Error('full')
      }),
    }

    expect(loadThemeMode(storage)).toBe('system')
    expect(saveThemeMode(storage, 'light')).toBe(false)
  })

  it('resolves system and explicit modes', () => {
    expect(resolveThemeMode('system', true)).toBe('dark')
    expect(resolveThemeMode('system', false)).toBe('light')
    expect(resolveThemeMode('dark', false)).toBe('dark')
  })
})
