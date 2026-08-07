export const THEME_MODE_SYSTEM = 'system'
export const THEME_MODE_LIGHT = 'light'
export const THEME_MODE_DARK = 'dark'
export const THEME_STORAGE_KEY = 'playground-theme'

const VALID_THEME_MODES = new Set([
  THEME_MODE_SYSTEM,
  THEME_MODE_LIGHT,
  THEME_MODE_DARK,
])

export const normalizeThemeMode = (value) =>
  VALID_THEME_MODES.has(value) ? value : THEME_MODE_SYSTEM

export function loadThemeMode(storage) {
  try {
    return normalizeThemeMode(storage?.getItem(THEME_STORAGE_KEY))
  } catch {
    return THEME_MODE_SYSTEM
  }
}

export function saveThemeMode(storage, mode) {
  try {
    storage?.setItem(THEME_STORAGE_KEY, normalizeThemeMode(mode))
    return true
  } catch {
    return false
  }
}

export function resolveThemeMode(mode, prefersDark) {
  const normalized = normalizeThemeMode(mode)
  return normalized === THEME_MODE_SYSTEM
    ? prefersDark ? THEME_MODE_DARK : THEME_MODE_LIGHT
    : normalized
}
