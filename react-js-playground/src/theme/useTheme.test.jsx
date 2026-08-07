import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTheme } from './useTheme.js'

describe('useTheme', () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('tracks the OS only in system mode and persists explicit selection', () => {
    let listener
    const media = {
      matches: false,
      addEventListener: vi.fn((_name, callback) => {
        listener = callback
      }),
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal('matchMedia', vi.fn(() => media))
    const storage = { getItem: vi.fn(() => 'system'), setItem: vi.fn() }
    const { result, unmount } = renderHook(() => useTheme(storage))

    expect(result.current.resolvedTheme).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')

    act(() => listener({ matches: true }))
    expect(result.current.resolvedTheme).toBe('dark')

    act(() => result.current.setThemeMode('light'))
    expect(result.current.themeMode).toBe('light')
    expect(result.current.resolvedTheme).toBe('light')
    expect(storage.setItem).toHaveBeenLastCalledWith('playground-theme', 'light')

    act(() => listener({ matches: true }))
    expect(result.current.resolvedTheme).toBe('light')

    unmount()
    expect(media.removeEventListener).toHaveBeenCalledWith('change', listener)
  })

  it('uses dark as the system fallback when matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined)
    const storage = { getItem: vi.fn(() => 'system'), setItem: vi.fn() }
    const { result } = renderHook(() => useTheme(storage))

    expect(result.current.resolvedTheme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})
