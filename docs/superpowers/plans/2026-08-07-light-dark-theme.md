# Светлая и тёмная темы — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить системную, светлую и тёмную темы с переключателем в выпадающем меню настроек и сохранением выбора между перезагрузками.

**Architecture:** Отдельный модуль темы валидирует и сохраняет пользовательский режим, а хук вычисляет фактическую тему и устанавливает `data-theme` на корневой элемент. `App` передаёт выбранную и фактическую тему в настройки и оба типа редакторов; CodeMirror меняет тему через `Compartment`, не пересоздавая `EditorView`.

**Tech Stack:** React 19, CodeMirror 6, CSS custom properties, Vitest, Testing Library, localStorage, `matchMedia`.

## Global Constraints

- Допустимые режимы: `system`, `light`, `dark`; значение по умолчанию — `system`.
- Ключ хранения — `playground-theme`; тема не входит в модель проекта и не сбрасывается вместе с проектом.
- Тема меняет интерфейс Playground и CodeMirror, но не содержимое preview iframe.
- Интерфейс настроек остаётся dropdown/popover в шапке и поддерживает русский и английский языки.
- Переключение CodeMirror не должно терять текст, курсор, выделение, прокрутку и undo/redo.
- Повреждённое хранилище и отсутствие `matchMedia` не должны ломать запуск.

---

## Структура файлов

- `src/theme/themeStorage.js` — константы, нормализация, чтение, запись и вычисление темы.
- `src/theme/themeStorage.test.js` — модульные тесты хранилища и fallback.
- `src/theme/useTheme.js` — React-состояние, `matchMedia`, `data-theme`.
- `src/theme/useTheme.test.jsx` — тесты системной темы и жизненного цикла.
- `src/components/SettingsPopover.jsx` — контрол выбора темы в существующем меню.
- `src/components/SettingsPopover.test.jsx` — локализация и callback выбора.
- `src/components/Toolbar.jsx`, `src/components/Toolbar.test.jsx` — передача theme props.
- `src/i18n/i18n.js`, `src/i18n/i18n.test.js` — русские и английские подписи.
- `src/App.jsx`, `src/App.test.jsx` — подключение хука и интеграционное поведение.
- `src/editor/editorExtensions.js`, `src/editor/editorExtensions.test.js` — светлое и тёмное расширения CodeMirror.
- `src/editor/CodeEditor.jsx`, `src/editor/CodeEditor.test.jsx` — переконфигурация темы без пересоздания редактора.
- `src/editor/EditorGrid.jsx`, `src/reactProject/ReactWorkspace.jsx` — доставка фактической темы во все редакторы.
- `src/index.css`, `src/App.css`, `src/App.styles.test.js` — цветовые токены, светлая палитра и адаптивный dropdown.

---

### Task 1: Состояние, хранилище и системная тема

**Files:**
- Create: `react-js-playground/src/theme/themeStorage.js`
- Create: `react-js-playground/src/theme/themeStorage.test.js`
- Create: `react-js-playground/src/theme/useTheme.js`
- Create: `react-js-playground/src/theme/useTheme.test.jsx`

**Interfaces:**
- Produces: `THEME_MODE_SYSTEM`, `THEME_MODE_LIGHT`, `THEME_MODE_DARK`, `THEME_STORAGE_KEY`, `normalizeThemeMode(value)`, `loadThemeMode(storage)`, `saveThemeMode(storage, mode)`, `resolveThemeMode(mode, prefersDark)`.
- Produces: `useTheme(storage?) -> { themeMode, resolvedTheme, setThemeMode }`.

- [ ] **Step 1: Написать падающие тесты доменной логики**

```js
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
      getItem: vi.fn(() => { throw new Error('blocked') }),
      setItem: vi.fn(() => { throw new Error('full') }),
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
```

- [ ] **Step 2: Запустить тест и подтвердить ожидаемое падение**

Run: `cd react-js-playground && npm test -- src/theme/themeStorage.test.js`

Expected: FAIL с сообщением, что `./themeStorage.js` не найден.

- [ ] **Step 3: Реализовать чистую доменную логику**

```js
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
```

- [ ] **Step 4: Написать падающий тест хука**

```jsx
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
      addEventListener: vi.fn((_name, callback) => { listener = callback }),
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
})
```

- [ ] **Step 5: Реализовать хук и fallback без `matchMedia`**

```js
import { useEffect, useMemo, useState } from 'react'
import {
  loadThemeMode,
  normalizeThemeMode,
  resolveThemeMode,
  saveThemeMode,
} from './themeStorage.js'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function useTheme(storage = window.localStorage) {
  const media = useMemo(
    () => typeof window.matchMedia === 'function'
      ? window.matchMedia(DARK_QUERY)
      : null,
    [],
  )
  const [themeMode, setThemeModeState] = useState(() => loadThemeMode(storage))
  const [prefersDark, setPrefersDark] = useState(
    () => media?.matches ?? true,
  )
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
```

- [ ] **Step 6: Запустить оба теста**

Run: `cd react-js-playground && npm test -- src/theme/themeStorage.test.js src/theme/useTheme.test.jsx`

Expected: 2 test files PASS.

- [ ] **Step 7: Зафиксировать задачу**

```bash
git add react-js-playground/src/theme
git commit -m "feat: добавить состояние темы"
```

---

### Task 2: Переключатель темы в dropdown настроек

**Files:**
- Modify: `react-js-playground/src/i18n/i18n.js`
- Modify: `react-js-playground/src/i18n/i18n.test.js`
- Modify: `react-js-playground/src/components/SettingsPopover.jsx`
- Modify: `react-js-playground/src/components/SettingsPopover.test.jsx`
- Modify: `react-js-playground/src/components/Toolbar.jsx`
- Modify: `react-js-playground/src/components/Toolbar.test.jsx`
- Modify: `react-js-playground/src/App.jsx`
- Modify: `react-js-playground/src/App.test.jsx`

**Interfaces:**
- Consumes: `useTheme() -> { themeMode, resolvedTheme, setThemeMode }`.
- Produces: `SettingsPopover` и `Toolbar` props `themeMode`, `onThemeModeChange`.
- Produces: `App` передаёт `resolvedTheme` редакторам; reset проекта не вызывает `setThemeMode`.

- [ ] **Step 1: Добавить падающие проверки переводов**

```js
expect(t('ru', 'settings.theme')).toBe('Тема')
expect(t('ru', 'theme.system')).toBe('Системная')
expect(t('ru', 'theme.light')).toBe('Светлая')
expect(t('ru', 'theme.dark')).toBe('Тёмная')
expect(t('en', 'settings.theme')).toBe('Theme')
expect(t('en', 'theme.system')).toBe('System')
expect(t('en', 'theme.light')).toBe('Light')
expect(t('en', 'theme.dark')).toBe('Dark')
```

Run: `cd react-js-playground && npm test -- src/i18n/i18n.test.js`

Expected: FAIL, ключи пока возвращаются как текст ключа.

- [ ] **Step 2: Добавить восемь ключей в словари `ru` и `en`**

```js
// ru
'settings.theme': 'Тема',
'theme.system': 'Системная',
'theme.light': 'Светлая',
'theme.dark': 'Тёмная',

// en
'settings.theme': 'Theme',
'theme.system': 'System',
'theme.light': 'Light',
'theme.dark': 'Dark',
```

- [ ] **Step 3: Расширить падающий компонентный тест**

В `renderSettings` добавить `themeMode: 'system'` и `onThemeModeChange: vi.fn()`, затем внутри первого теста:

```jsx
await user.selectOptions(screen.getByLabelText(t('en', 'settings.theme')), 'dark')
expect(props.onThemeModeChange).toHaveBeenCalledWith('dark')
```

Run: `cd react-js-playground && npm test -- src/components/SettingsPopover.test.jsx`

Expected: FAIL — поле темы ещё не существует.

- [ ] **Step 4: Добавить select темы в существующую панель**

Добавить props `themeMode`, `onThemeModeChange` и сразу после выбора языка вставить:

```jsx
<label>
  {t(language, 'settings.theme')}
  <select
    value={themeMode}
    onChange={(event) => onThemeModeChange(event.target.value)}
  >
    <option value="system">{t(language, 'theme.system')}</option>
    <option value="light">{t(language, 'theme.light')}</option>
    <option value="dark">{t(language, 'theme.dark')}</option>
  </select>
</label>
```

- [ ] **Step 5: Протянуть controlled props через `Toolbar`**

Добавить `themeMode` и `onThemeModeChange` в сигнатуру `Toolbar` и передать их в `SettingsPopover`. В обоих тестах `Toolbar` добавить эти props и проверить выбор `dark`:

```jsx
await user.selectOptions(screen.getByLabelText(t('ru', 'settings.theme')), 'dark')
expect(onThemeModeChange).toHaveBeenCalledWith('dark')
```

- [ ] **Step 6: Подключить хук в `App` и написать интеграционный тест**

В начале `App`:

```jsx
const { themeMode, resolvedTheme, setThemeMode } = useTheme()
```

В `Toolbar`:

```jsx
themeMode={themeMode}
onThemeModeChange={setThemeMode}
```

Импортировать `THEME_STORAGE_KEY` и добавить интеграционный тест:

```jsx
it('persists the selected theme independently from project reset', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  seedProject({ language: 'ru' })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<App />)

  await user.click(screen.getByRole('button', { name: 'Настройки' }))
  await user.selectOptions(screen.getByLabelText('Тема'), 'light')
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')

  await user.click(screen.getByRole('button', { name: 'Сбросить' }))
  await user.click(screen.getByRole('button', { name: 'Настройки' }))
  expect(screen.getByLabelText('Тема')).toHaveValue('light')
  expect(document.documentElement.dataset.theme).toBe('light')
})
```

Run: `cd react-js-playground && npm test -- src/i18n/i18n.test.js src/components/SettingsPopover.test.jsx src/components/Toolbar.test.jsx src/App.test.jsx`

Expected: PASS; существующие тесты меню, Escape и reset остаются зелёными.

- [ ] **Step 7: Зафиксировать задачу**

```bash
git add react-js-playground/src/i18n react-js-playground/src/components react-js-playground/src/App.jsx react-js-playground/src/App.test.jsx
git commit -m "feat: добавить выбор темы в настройки"
```

---

### Task 3: Переконфигурация темы CodeMirror без потери состояния

**Files:**
- Modify: `react-js-playground/src/editor/editorExtensions.js`
- Modify: `react-js-playground/src/editor/editorExtensions.test.js`
- Modify: `react-js-playground/src/editor/CodeEditor.jsx`
- Modify: `react-js-playground/src/editor/CodeEditor.test.jsx`
- Modify: `react-js-playground/src/editor/EditorGrid.jsx`
- Modify: `react-js-playground/src/reactProject/ReactWorkspace.jsx`
- Modify: `react-js-playground/src/App.jsx`

**Interfaces:**
- Consumes: `resolvedTheme` со значением `light|dark`.
- Produces: `editorThemeExtension(resolvedTheme)`.
- `CodeEditor` получает обязательный prop `resolvedTheme`; `EditorGrid` и `ReactWorkspace` передают его каждому редактору.

- [ ] **Step 1: Написать падающий тест расширений темы**

```js
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { editorThemeExtension } from './editorExtensions.js'

it.each(['light', 'dark'])('creates a %s editor theme', (theme) => {
  const state = EditorState.create({
    extensions: [editorThemeExtension(theme)],
  })
  const parent = document.createElement('div')
  const view = new EditorView({ state, parent })
  expect(parent.querySelector('.cm-editor')).toBeInTheDocument()
  view.destroy()
})
```

Run: `cd react-js-playground && npm test -- src/editor/editorExtensions.test.js`

Expected: FAIL — export не найден.

- [ ] **Step 2: Выделить тёмное и светлое расширения**

Удалить `oneDark` из постоянного массива `editorExtensions` и экспортировать:

```js
import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language'

const lightEditorTheme = EditorView.theme({
  '&': { color: '#172033', backgroundColor: '#ffffff' },
  '.cm-content': { caretColor: '#4f46e5' },
  '.cm-gutters': {
    color: '#667085',
    backgroundColor: '#f6f8fc',
    borderRightColor: '#d8deea',
  },
  '&.cm-focused .cm-cursor': { borderLeftColor: '#4f46e5' },
  '&.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: '#c7d2fe',
  },
}, { dark: false })

export const editorThemeExtension = (theme) =>
  theme === 'light'
    ? [lightEditorTheme, syntaxHighlighting(defaultHighlightStyle, { fallback: true })]
    : oneDark
```

- [ ] **Step 3: Написать тест сохранения экземпляра и состояния редактора**

Добавить `import { undo } from '@codemirror/commands'` в `CodeEditor.test.jsx`, затем тест:

```jsx
it('reconfigures theme without recreating the editor or losing history', () => {
  const { rerender } = render(
    <CodeEditor {...props} value="const n = 1" resolvedTheme="dark" />,
  )
  const editor = screen.getByLabelText('HTML code editor')
  const originalView = EditorView.findFromDOM(editor)
  const nextValue = 'const n = 1\nconst m = 2'
  act(() => originalView.dispatch({
    changes: { from: originalView.state.doc.length, insert: '\nconst m = 2' },
    selection: { anchor: 5 },
  }))
  originalView.scrollDOM.scrollTop = 12

  rerender(<CodeEditor {...props} value={nextValue} resolvedTheme="light" />)

  expect(EditorView.findFromDOM(editor)).toBe(originalView)
  expect(originalView.state.doc.toString()).toBe(nextValue)
  expect(originalView.state.selection.main.anchor).toBe(5)
  expect(originalView.scrollDOM.scrollTop).toBe(12)
  act(() => undo(originalView))
  expect(originalView.state.doc.toString()).toBe('const n = 1')
})
```

Run: `cd react-js-playground && npm test -- src/editor/CodeEditor.test.jsx`

Expected: FAIL — `resolvedTheme` ещё не управляет CodeMirror.

- [ ] **Step 4: Добавить `Compartment` в `CodeEditor`**

```jsx
import { Compartment, EditorState } from '@codemirror/state'
import { editorThemeExtension } from './editorExtensions.js'

const themeCompartmentRef = useRef(new Compartment())
```

Добавить `resolvedTheme` в props и `initialSettingsRef`. При создании state добавить в extensions:

```jsx
[
  ...editorExtensions(
    initialLanguage,
    callbacksRef,
    externalUpdateRef,
    initialSourceId,
    initialAriaLabel,
  ),
  themeCompartmentRef.current.of(editorThemeExtension(initialResolvedTheme)),
]
```

Добавить отдельный эффект:

```jsx
useEffect(() => {
  const view = viewRef.current
  if (!view) return
  view.dispatch({
    effects: themeCompartmentRef.current.reconfigure(
      editorThemeExtension(resolvedTheme),
    ),
  })
}, [resolvedTheme])
```

- [ ] **Step 5: Передать `resolvedTheme` во все редакторы**

Добавить prop в `EditorGrid` и `ReactWorkspace`, затем в каждый `<CodeEditor>`:

```jsx
resolvedTheme={resolvedTheme}
```

В `App` передать вычисленную тему в обе ветки workspace.

- [ ] **Step 6: Запустить тесты редактора и рабочих областей**

Run: `cd react-js-playground && npm test -- src/editor/editorExtensions.test.js src/editor/CodeEditor.test.jsx src/editor/EditorGrid.test.jsx src/reactProject/ReactWorkspace.test.jsx`

Expected: PASS; переключение темы не создаёт новый `EditorView`.

- [ ] **Step 7: Зафиксировать задачу**

```bash
git add react-js-playground/src/editor react-js-playground/src/reactProject/ReactWorkspace.jsx react-js-playground/src/App.jsx
git commit -m "feat: синхронизировать тему редакторов"
```

---

### Task 4: Светлая палитра всего интерфейса и адаптивность меню

**Files:**
- Modify: `react-js-playground/src/index.css`
- Modify: `react-js-playground/src/App.css`
- Modify: `react-js-playground/src/App.styles.test.js`

**Interfaces:**
- Consumes: `html[data-theme="light|dark"]` из `useTheme`.
- Produces: семантические CSS-переменные обеих тем; iframe preview сохраняет собственный белый canvas.

- [ ] **Step 1: Добавить падающие проверки светлой палитры и мобильного dropdown**

```js
it('defines complete light and dark theme tokens', () => {
  expect(appCss).toContain(":root[data-theme='light']")
  expect(appCss).toContain('--surface-root: #f4f6fb')
  expect(appCss).toContain('--text-main: #172033')
  expect(indexCss).toContain('color-scheme: dark')
  expect(indexCss).toContain(":root[data-theme='light']")
})

it('keeps the settings dropdown inside a narrow viewport', () => {
  expect(appCss).toMatch(
    /@media\s*\(max-width:\s*560px\)[\s\S]*?\.settings-popover\s*\{[^}]*position:\s*static/,
  )
  expect(appCss).toMatch(
    /\.settings-popover__panel\s*\{[^}]*width:\s*min\(300px,\s*calc\(100vw\s*-\s*24px\)\)/,
  )
})
```

Run: `cd react-js-playground && npm test -- src/App.styles.test.js`

Expected: FAIL — светлая палитра ещё не определена.

- [ ] **Step 2: Определить общие и светлые токены**

В `App.css` сохранить текущие тёмные значения в `:root`, добавить переменные `--on-accent`, `--shadow-color`, `--focus-ring`, `--warning-surface`, `--warning-text`, `--error-surface`, `--error-text`, `--preview-canvas`, затем добавить:

```css
:root[data-theme='light'] {
  --surface-root: #f4f6fb;
  --surface-header: rgba(255, 255, 255, 0.92);
  --surface-panel: #ffffff;
  --surface-panel-raised: #f7f8fc;
  --surface-input: #f1f3f8;
  --surface-hover: #e9edfa;
  --border-subtle: #d8deea;
  --border-strong: #aab4c6;
  --accent: #6366f1;
  --accent-strong: #4f46e5;
  --accent-soft: rgba(79, 70, 229, 0.11);
  --text-main: #172033;
  --text-secondary: #46536b;
  --text-muted: #6f7b91;
  --success: #16845b;
  --warning: #a86808;
  --error: #c43d55;
  --info: #087ea4;
  --on-accent: #ffffff;
  --shadow-color: rgba(23, 32, 51, 0.14);
  --focus-ring: #4f46e5;
  --warning-surface: #fff7df;
  --warning-text: #704700;
  --error-surface: #fff0f2;
  --error-text: #9f2940;
  --preview-canvas: #ffffff;
}
```

В `index.css`:

```css
:root { color-scheme: dark; }
:root[data-theme='light'] { color-scheme: light; }
```

- [ ] **Step 3: Перевести интерфейсные цвета на токены**

Заменить жёсткие значения у header status, primary buttons, focus outlines, diagnostic rows, output logs, error boundary и shadows на перечисленные переменные. Белый фон `.preview-pane iframe` и React preview оставить как `var(--preview-canvas)`, чтобы UI-тема не меняла пользовательский preview.

Добавить плавное переключение только для контейнеров интерфейса:

```css
.app-root,
.app-header,
.settings-popover__panel,
.editor-grid__panel,
.output-panel,
.react-file-explorer {
  transition: color 140ms ease, background-color 140ms ease, border-color 140ms ease;
}
```

Существующий `@media (prefers-reduced-motion: reduce)` должен обнулять эти transitions.

- [ ] **Step 4: Закрепить dropdown в шапке и внутри мобильного viewport**

Сохранить desktop-привязку `right: 0`, а в `@media (max-width: 560px)` добавить:

```css
.settings-popover {
  position: static;
}

.settings-popover__panel {
  right: 12px;
  left: 12px;
  width: auto;
}
```

- [ ] **Step 5: Запустить style и component тесты**

Run: `cd react-js-playground && npm test -- src/App.styles.test.js src/components/SettingsPopover.test.jsx`

Expected: PASS.

- [ ] **Step 6: Зафиксировать задачу**

```bash
git add react-js-playground/src/index.css react-js-playground/src/App.css react-js-playground/src/App.styles.test.js
git commit -m "style: добавить светлую палитру Playground"
```

---

### Task 5: Полная проверка и подготовка к публикации

**Files:**
- Modify only if verification exposes a defect: files already listed in Tasks 1–4.

**Interfaces:**
- Consumes: completed theme feature.
- Produces: verified production build suitable for the existing GitHub Pages workflow.

- [ ] **Step 1: Запустить весь набор тестов**

Run: `cd react-js-playground && npm test`

Expected: all test files PASS, 0 failed.

- [ ] **Step 2: Запустить lint**

Run: `cd react-js-playground && npm run lint`

Expected: exit code 0, no ESLint errors.

- [ ] **Step 3: Собрать production bundle**

Run: `cd react-js-playground && npm run build`

Expected: exit code 0; Vite creates `dist/`.

- [ ] **Step 4: Провести ручную проверку в браузере**

Run: `cd react-js-playground && npm run dev -- --host 127.0.0.1`

Проверить desktop и ширину 360 px:

1. Dropdown открывается из шапки и не выходит за viewport.
2. `Системная`, `Светлая`, `Тёмная` сразу меняют UI и все Web/JS/React редакторы.
3. Смена темы ОС обновляет только режим `Системная`.
4. Перезагрузка восстанавливает выбор.
5. Сброс проекта не меняет тему.
6. Текст, курсор и undo/redo CodeMirror сохраняются.
7. Preview iframe не перекрашивается.
8. Escape и клик вне dropdown закрывают меню и возвращают фокус.

- [ ] **Step 5: Проверить итоговый diff**

Run: `git status --short && git diff --check && git log -5 --oneline`

Expected: нет незакоммиченных файлов, `git diff --check` не выводит ошибок, последние коммиты соответствуют Tasks 1–4.
