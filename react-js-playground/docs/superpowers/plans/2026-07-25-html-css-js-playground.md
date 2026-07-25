# HTML/CSS/JavaScript Playground Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Превратить текущий React/Vite-прототип в однопроектную HTML/CSS/JavaScript-песочницу с тремя редакторами, sandbox-предпросмотром, двуязычной диагностикой, форматированием и автосохранением.

**Architecture:** React управляет проектом и настройками, CodeMirror 6 редактирует три независимых документа, а пользовательский код выполняется только в новом `iframe` с `sandbox="allow-scripts"`. Чистые модули подготавливают код, очищают HTML, нормализуют диагностику и хранят проект; `postMessage` связывает sandbox с панелями Console, Ошибки и Результат.

**Tech Stack:** React 19, Vite 7, CodeMirror 6, Prettier 3 standalone, Acorn, acorn-walk, magic-string, Vitest, Testing Library, jsdom.

## Global Constraints

- Первая версия хранит ровно один проект локально и не добавляет аккаунты, сервер, npm-импорты, JSX/React-компиляцию или публикацию.
- HTML и CSS необязательны; пустые поля не мешают запуску JavaScript.
- Desktop показывает три редактора одновременно; при ширине менее 900 px редакторы становятся вкладками.
- Автозапуск включён по умолчанию и использует debounce 600 мс; ручной запуск доступен через кнопку и `Ctrl+Enter`.
- Автосохранение использует debounce 300 мс и версионированный ключ `html-css-js-playground:v1`.
- Предпросмотр использует новый `iframe` на каждый запуск и `sandbox="allow-scripts"` без `allow-same-origin`.
- HTML-панель не исполняет `<script>` и inline-атрибуты `on*`; пользователю показывается локализованное предупреждение.
- Повторяющиеся ошибки объединяются по нормализованному сообщению, источнику, строке и столбцу; обычные Console-сообщения не объединяются.
- Интерфейс поддерживает `ru` и `en`; оригинальный текст runtime-ошибки всегда сохраняется.
- Распространённые циклы ограничены дедлайном 2000 мс.
- Горячие клавиши: `Ctrl+Enter` — запуск, `Ctrl+Shift+F` — форматирование активного редактора.
- Перед завершением должны пройти `npm run lint`, `npm run test` и `npm run build`.

---

## File Map

### Existing files to modify

- `package.json` — зависимости и тестовые scripts.
- `package-lock.json` — lockfile после установки зависимостей.
- `.gitignore` — исключение `.superpowers/`.
- `vite.config.js` — Vitest/jsdom configuration.
- `src/App.jsx` — orchestration рабочего пространства.
- `src/App.css` — desktop/mobile layout и component styling.
- `src/index.css` — global reset, typography и color tokens.
- `src/main.jsx` — корневой ErrorBoundary.
- `README.md` — назначение, команды и ограничения первой версии.

### Existing files to remove after replacement

- `src/Editor.jsx` — заменяется `src/editor/CodeEditor.jsx` и `src/editor/EditorGrid.jsx`.
- `src/ResultPanel.jsx` — заменяется `src/output/OutputPanel.jsx`.

### New project/state files

- `src/project/defaultProject.js` — стартовый проект и настройки.
- `src/project/projectStorage.js` — versioned localStorage API.
- `src/project/projectStorage.test.js` — storage tests.
- `src/i18n/i18n.js` — словари UI и diagnostic explanations.
- `src/i18n/i18n.test.js` — language tests.

### New diagnostic files

- `src/diagnostics/diagnostics.js` — normalize, dedupe, sort and localize.
- `src/diagnostics/diagnostics.test.js` — diagnostic unit tests.

### New preview files

- `src/preview/htmlSanitizer.js` — удаление executable HTML.
- `src/preview/htmlSanitizer.test.js` — sanitizer tests.
- `src/preview/codeInstrumenter.js` — AST transformation and loop guards.
- `src/preview/codeInstrumenter.test.js` — instrumentation tests.
- `src/preview/previewDocument.js` — immutable iframe bootstrap document.
- `src/preview/previewDocument.test.js` — bootstrap contract tests.
- `src/preview/messageProtocol.js` — run identity and message validation.
- `src/preview/messageProtocol.test.js` — protocol tests.
- `src/preview/PreviewPane.jsx` — iframe lifecycle and payload delivery.
- `src/preview/PreviewPane.test.jsx` — component protocol tests.

### New editor/output files

- `src/editor/editorExtensions.js` — CodeMirror language and keymap configuration.
- `src/editor/CodeEditor.jsx` — React wrapper around EditorView.
- `src/editor/CodeEditor.test.jsx` — editor behavior tests.
- `src/editor/EditorGrid.jsx` — three-column/mobile-tab container.
- `src/editor/EditorGrid.test.jsx` — responsive state behavior tests.
- `src/output/OutputPanel.jsx` — Console, Ошибки and Результат tabs.
- `src/output/OutputPanel.test.jsx` — output navigation tests.
- `src/components/Toolbar.jsx` — workspace controls.
- `src/components/Toolbar.test.jsx` — control callbacks and localization.
- `src/components/ErrorBoundary.jsx` — recoverable React failure screen.
- `src/App.test.jsx` — integrated workspace state tests.

### Test setup

- `src/test/setup.js` — jest-dom registration and browser API cleanup.

---

### Task 1: Test foundation, language model, and local project persistence

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `vite.config.js`
- Modify: `.gitignore`
- Create: `src/test/setup.js`
- Create: `src/project/defaultProject.js`
- Create: `src/project/projectStorage.js`
- Create: `src/project/projectStorage.test.js`
- Create: `src/i18n/i18n.js`
- Create: `src/i18n/i18n.test.js`

**Interfaces:**
- Produces: `detectLanguage(browserLanguage): 'ru' | 'en'`.
- Produces: `t(language, key, variables?): string`.
- Produces: `createDefaultProject(language): ProjectState`.
- Produces: `loadProject(storage, browserLanguage): { project: ProjectState, recovered: boolean }`.
- Produces: `saveProject(storage, project): void`.

- [ ] **Step 1: Install runtime and test dependencies and normalize CodeMirror 6**

Run:

```powershell
npm uninstall @codemirror/basic-setup @codemirror/matchbrackets
npm install @codemirror/lang-html @codemirror/lang-css @codemirror/lint @codemirror/autocomplete @codemirror/search acorn acorn-walk magic-string
npm install --save-dev vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom
```

Expected: `package.json` contains the new packages, legacy CodeMirror 0.20 packages are absent, and npm exits with code 0.

- [ ] **Step 2: Add test scripts and jsdom setup**

Add to `package.json` scripts:

```json
{
  "test": "vitest run",
  "test:watch": "vitest"
}
```

Extend `vite.config.js`:

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['prettier/standalone', 'prettier/plugins/babel', 'prettier/plugins/estree', 'prettier/plugins/html', 'prettier/plugins/postcss'],
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    clearMocks: true,
  },
})
```

Create `src/test/setup.js`:

```js
import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})
```

Append `.superpowers/` to `.gitignore`.

- [ ] **Step 3: Write failing i18n and storage tests**

Create tests covering exact contracts:

```js
import { describe, expect, it } from 'vitest'
import { detectLanguage, t } from './i18n.js'

describe('i18n', () => {
  it('detects Russian and falls back to English', () => {
    expect(detectLanguage('ru-RU')).toBe('ru')
    expect(detectLanguage('de-DE')).toBe('en')
  })

  it('interpolates translated variables', () => {
    expect(t('ru', 'diagnostic.undefinedName', { name: 'user' }))
      .toBe('Имя “user” не определено')
    expect(t('en', 'toolbar.run')).toBe('Run')
  })
})
```

```js
import { describe, expect, it } from 'vitest'
import { createDefaultProject } from './defaultProject.js'
import { loadProject, saveProject, STORAGE_KEY } from './projectStorage.js'

describe('projectStorage', () => {
  it('returns a localized default for missing data', () => {
    expect(loadProject(window.localStorage, 'ru-RU'))
      .toEqual({ project: createDefaultProject('ru'), recovered: false })
  })

  it('round-trips version 1 data', () => {
    const project = { ...createDefaultProject('en'), javascript: '2 + 3' }
    saveProject(window.localStorage, project)
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY))).toEqual(project)
    expect(loadProject(window.localStorage, 'en-US'))
      .toEqual({ project, recovered: false })
  })

  it('recovers from malformed data', () => {
    window.localStorage.setItem(STORAGE_KEY, '{bad json')
    expect(loadProject(window.localStorage, 'en-US'))
      .toEqual({ project: createDefaultProject('en'), recovered: true })
  })
})
```

- [ ] **Step 4: Run focused tests to verify failure**

Run:

```powershell
npm run test -- src/i18n/i18n.test.js src/project/projectStorage.test.js
```

Expected: FAIL because the imported modules do not exist.

- [ ] **Step 5: Implement dictionaries and versioned storage**

`defaultProject.js` must export a fresh object and include the spec schema:

```js
export function createDefaultProject(language) {
  const isRussian = language === 'ru'
  return {
    version: 1,
    html: isRussian
      ? '<main class="welcome">\n  <h1>Привет, Playground!</h1>\n  <button id="hello">Нажми меня</button>\n</main>'
      : '<main class="welcome">\n  <h1>Hello, Playground!</h1>\n  <button id="hello">Click me</button>\n</main>',
    css: '.welcome {\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  font-family: system-ui, sans-serif;\n}\n\nbutton {\n  padding: 0.75rem 1rem;\n}',
    javascript: isRussian
      ? "const button = document.querySelector('#hello')\n\nbutton.addEventListener('click', () => {\n  console.log('Привет!')\n})"
      : "const button = document.querySelector('#hello')\n\nbutton.addEventListener('click', () => {\n  console.log('Hello!')\n})",
    language,
    autoRun: true,
    activeEditor: 'html',
    splitRatio: 55,
  }
}
```

`projectStorage.js` must validate all fields before accepting saved data:

```js
import { createDefaultProject } from './defaultProject.js'
import { detectLanguage } from '../i18n/i18n.js'

export const STORAGE_KEY = 'html-css-js-playground:v1'

const isProject = (value) =>
  value?.version === 1 &&
  typeof value.html === 'string' &&
  typeof value.css === 'string' &&
  typeof value.javascript === 'string' &&
  ['ru', 'en'].includes(value.language) &&
  typeof value.autoRun === 'boolean' &&
  ['html', 'css', 'javascript'].includes(value.activeEditor) &&
  Number.isFinite(value.splitRatio)

export function loadProject(storage, browserLanguage) {
  const language = detectLanguage(browserLanguage)
  const fallback = createDefaultProject(language)
  const raw = storage.getItem(STORAGE_KEY)
  if (raw === null) return { project: fallback, recovered: false }
  try {
    const saved = JSON.parse(raw)
    if (isProject(saved)) return { project: saved, recovered: false }
    storage.removeItem(STORAGE_KEY)
    return { project: fallback, recovered: true }
  } catch {
    storage.removeItem(STORAGE_KEY)
    return { project: fallback, recovered: true }
  }
}

export function saveProject(storage, project) {
  storage.setItem(STORAGE_KEY, JSON.stringify(project))
}
```

Implement `i18n.js` with these complete dictionaries and interpolation:

```js
const dictionaries = {
  ru: {
    'app.title': 'JS Playground',
    'toolbar.language': 'Язык',
    'toolbar.run': 'Запустить',
    'toolbar.formatAll': 'Форматировать всё',
    'toolbar.reset': 'Сбросить',
    'toolbar.autoRun': 'Автозапуск',
    'toolbar.saving': 'Сохранение…',
    'toolbar.saved': 'Сохранено',
    'editor.html': 'HTML',
    'editor.css': 'CSS',
    'editor.javascript': 'JavaScript',
    'editor.format': 'Форматировать',
    'preview.title': 'Предпросмотр',
    'preview.reload': 'Перезапустить',
    'preview.openSeparate': 'Открыть отдельно',
    'output.console': 'Console',
    'output.errors': 'Ошибки',
    'output.result': 'Результат',
    'output.emptyConsole': 'Сообщений пока нет',
    'output.emptyErrors': 'Ошибок пока нет',
    'output.emptyResult': 'Результата пока нет',
    'diagnostic.undefinedName': 'Имя “{name}” не определено',
    'diagnostic.timeout': 'Выполнение остановлено: возможно, в коде бесконечный цикл',
    'diagnostic.unknown': 'Ошибка выполнения кода',
    'diagnostic.scriptTag': 'Перенесите содержимое <script> в JavaScript-редактор',
    'diagnostic.inlineHandler': 'Перенесите обработчик {name} в JavaScript-редактор',
    'severity.error': 'Ошибка',
    'severity.warning': 'Предупреждение',
    'severity.info': 'Информация',
    'source.html': 'HTML',
    'source.css': 'CSS',
    'source.javascript': 'JavaScript',
    'source.runtime': 'Выполнение',
    'confirm.reset': 'Сбросить текущий проект?',
    'errorBoundary.title': 'Рабочая область столкнулась с ошибкой',
    'errorBoundary.reload': 'Перезагрузить',
    'notice.formatFailed': 'Не удалось отформатировать код',
    'notice.storageRecovered': 'Повреждённое локальное сохранение сброшено',
  },
  en: {
    'app.title': 'JS Playground',
    'toolbar.language': 'Language',
    'toolbar.run': 'Run',
    'toolbar.formatAll': 'Format all',
    'toolbar.reset': 'Reset',
    'toolbar.autoRun': 'Auto-run',
    'toolbar.saving': 'Saving…',
    'toolbar.saved': 'Saved',
    'editor.html': 'HTML',
    'editor.css': 'CSS',
    'editor.javascript': 'JavaScript',
    'editor.format': 'Format',
    'preview.title': 'Preview',
    'preview.reload': 'Reload',
    'preview.openSeparate': 'Open separately',
    'output.console': 'Console',
    'output.errors': 'Errors',
    'output.result': 'Result',
    'output.emptyConsole': 'No messages yet',
    'output.emptyErrors': 'No errors yet',
    'output.emptyResult': 'No result yet',
    'diagnostic.undefinedName': 'Name “{name}” is not defined',
    'diagnostic.timeout': 'Execution stopped: the code may contain an infinite loop',
    'diagnostic.unknown': 'Code execution error',
    'diagnostic.scriptTag': 'Move <script> contents to the JavaScript editor',
    'diagnostic.inlineHandler': 'Move the {name} handler to the JavaScript editor',
    'severity.error': 'Error',
    'severity.warning': 'Warning',
    'severity.info': 'Information',
    'source.html': 'HTML',
    'source.css': 'CSS',
    'source.javascript': 'JavaScript',
    'source.runtime': 'Runtime',
    'confirm.reset': 'Reset the current project?',
    'errorBoundary.title': 'The workspace encountered an error',
    'errorBoundary.reload': 'Reload',
    'notice.formatFailed': 'Could not format the code',
    'notice.storageRecovered': 'The damaged local save was reset',
  },
}

export const detectLanguage = (browserLanguage = '') =>
  browserLanguage.toLowerCase().startsWith('ru') ? 'ru' : 'en'

export function t(language, key, variables = {}) {
  const template = dictionaries[language]?.[key] ?? dictionaries.en[key] ?? key
  return template.replace(/\{(\w+)\}/g, (_, name) =>
    Object.prototype.hasOwnProperty.call(variables, name) ? String(variables[name]) : `{${name}}`)
}
```

- [ ] **Step 6: Run tests and quality checks**

Run:

```powershell
npm run test -- src/i18n/i18n.test.js src/project/projectStorage.test.js
npm run lint
```

Expected: all focused tests PASS and ESLint exits 0.

- [ ] **Step 7: Commit**

```powershell
git add package.json package-lock.json vite.config.js .gitignore src/test src/project src/i18n
git commit --only -m "feat: add project persistence and localization" -- package.json package-lock.json vite.config.js .gitignore src/test src/project src/i18n
```

---

### Task 2: Normalized, localized, deduplicated diagnostics

**Files:**
- Create: `src/diagnostics/diagnostics.js`
- Create: `src/diagnostics/diagnostics.test.js`
- Modify: `src/i18n/i18n.js`

**Interfaces:**
- Consumes: `t(language, key, variables?)`.
- Produces: `normalizeDiagnostic(input, language): Diagnostic`.
- Produces: `dedupeDiagnostics(inputs, language): Diagnostic[]`.
- `Diagnostic` shape: `{ id, source, severity, message, explanation, line, column, from, to, count, runId }`.

- [ ] **Step 1: Write failing diagnostics tests**

```js
import { describe, expect, it } from 'vitest'
import { dedupeDiagnostics, normalizeDiagnostic } from './diagnostics.js'

describe('diagnostics', () => {
  it('localizes known ReferenceErrors while preserving the original', () => {
    const item = normalizeDiagnostic({
      source: 'javascript',
      severity: 'error',
      message: 'ReferenceError: user is not defined',
      line: 4,
      column: 8,
    }, 'ru')
    expect(item.explanation).toBe('Имя “user” не определено')
    expect(item.message).toBe('ReferenceError: user is not defined')
  })

  it('deduplicates by normalized message and location', () => {
    const repeated = {
      source: 'runtime',
      severity: 'error',
      message: 'TypeError: value is not a function',
      line: 2,
      column: 4,
      runId: 'run-1',
    }
    expect(dedupeDiagnostics([repeated, repeated, repeated], 'en'))
      .toEqual([expect.objectContaining({ count: 3 })])
  })

  it('does not merge different locations', () => {
    const base = { source: 'css', severity: 'error', message: 'Unexpected token' }
    expect(dedupeDiagnostics([
      { ...base, line: 1, column: 1 },
      { ...base, line: 2, column: 1 },
    ], 'en')).toHaveLength(2)
  })
})
```

- [ ] **Step 2: Run test to verify failure**

Run: `npm run test -- src/diagnostics/diagnostics.test.js`

Expected: FAIL because `diagnostics.js` does not exist.

- [ ] **Step 3: Implement normalization and stable dedupe keys**

Use these exact public rules:

```js
import { t } from '../i18n/i18n.js'

const referencePattern = /^(?:ReferenceError:\s*)?(.+?) is not defined$/
const timeoutMessage = '__PLAYGROUND_TIMEOUT__'

const cleanMessage = (message) => String(message).replace(/\s+/g, ' ').trim()

function explain(input, language) {
  if (input.code === 'html.scriptTag') return t(language, 'diagnostic.scriptTag')
  if (input.code === 'html.inlineHandler') {
    return t(language, 'diagnostic.inlineHandler', input.variables)
  }
  const normalized = cleanMessage(input.message)
  const referenceMatch = normalized.match(referencePattern)
  if (referenceMatch) {
    return t(language, 'diagnostic.undefinedName', { name: referenceMatch[1] })
  }
  if (normalized.includes(timeoutMessage)) {
    return t(language, 'diagnostic.timeout')
  }
  return t(language, 'diagnostic.unknown')
}

export function normalizeDiagnostic(input, language) {
  const message = cleanMessage(input.message)
  const line = Number.isInteger(input.line) ? input.line : null
  const column = Number.isInteger(input.column) ? input.column : null
  const source = input.source || 'runtime'
  const key = [source, message.toLowerCase(), line ?? '', column ?? ''].join('|')
  return {
    id: key,
    source,
    severity: input.severity || 'error',
    message,
    explanation: explain(input, language),
    line,
    column,
    from: Number.isInteger(input.from) ? input.from : null,
    to: Number.isInteger(input.to) ? input.to : null,
    count: 1,
    runId: input.runId || null,
  }
}

export function dedupeDiagnostics(inputs, language) {
  const byKey = new Map()
  for (const input of inputs) {
    const item = normalizeDiagnostic(input, language)
    const existing = byKey.get(item.id)
    byKey.set(item.id, existing ? { ...existing, count: existing.count + 1 } : item)
  }
  return [...byKey.values()].sort((a, b) =>
    a.source.localeCompare(b.source) ||
    (a.line ?? Number.MAX_SAFE_INTEGER) - (b.line ?? Number.MAX_SAFE_INTEGER) ||
    (a.column ?? Number.MAX_SAFE_INTEGER) - (b.column ?? Number.MAX_SAFE_INTEGER))
}
```

Confirm the Task 1 dictionaries contain every diagnostic, severity, and source key consumed here; do not introduce component-local translations.

- [ ] **Step 4: Run focused and existing tests**

Run:

```powershell
npm run test -- src/diagnostics/diagnostics.test.js src/i18n/i18n.test.js
npm run lint
```

Expected: all tests PASS and ESLint exits 0.

- [ ] **Step 5: Commit**

```powershell
git add src/diagnostics src/i18n/i18n.js
git commit --only -m "feat: normalize playground diagnostics" -- src/diagnostics src/i18n/i18n.js
```

---

### Task 3: HTML sanitization and JavaScript instrumentation

**Files:**
- Create: `src/preview/htmlSanitizer.js`
- Create: `src/preview/htmlSanitizer.test.js`
- Create: `src/preview/codeInstrumenter.js`
- Create: `src/preview/codeInstrumenter.test.js`

**Interfaces:**
- Produces: `sanitizeHtml(source): { html: string, warnings: RawDiagnostic[] }`.
- Produces: `instrumentJavaScript(source, guardIdentifier): { code: string, syntaxDiagnostics: RawDiagnostic[] }`.
- `RawDiagnostic` has `{ source, severity, message, line, column, from, to }`.

- [ ] **Step 1: Write failing sanitizer tests**

```js
import { describe, expect, it } from 'vitest'
import { sanitizeHtml } from './htmlSanitizer.js'

describe('sanitizeHtml', () => {
  it('removes scripts and inline event handlers', () => {
    const result = sanitizeHtml('<button onclick="alert(1)">Hi</button><script>evil()</script>')
    expect(result.html).toBe('<button>Hi</button>')
    expect(result.warnings).toHaveLength(2)
    expect(result.warnings.every((item) => item.source === 'html')).toBe(true)
  })

  it('keeps ordinary markup', () => {
    expect(sanitizeHtml('<main><h1>Hello</h1></main>').html)
      .toBe('<main><h1>Hello</h1></main>')
  })
})
```

- [ ] **Step 2: Write failing instrumentation tests**

```js
import { describe, expect, it } from 'vitest'
import { instrumentJavaScript } from './codeInstrumenter.js'

describe('instrumentJavaScript', () => {
  it('returns the final expression', () => {
    const result = instrumentJavaScript('const x = 2\nx + 3', '__guard')
    expect(result.syntaxDiagnostics).toEqual([])
    expect(result.code).toContain('return (x + 3)')
  })

  it.each([
    'for (;;) {}',
    'for (const value of values) {}',
    'for (const key in object) {}',
    'while (true) {}',
    'do {} while (true)',
  ])('adds a guard to %s', (source) => {
    const result = instrumentJavaScript(source, '__guard')
    expect(result.code).toContain('__guard()')
  })

  it('turns a parse failure into a positioned diagnostic', () => {
    const result = instrumentJavaScript('const =', '__guard')
    expect(result.code).toBe('')
    expect(result.syntaxDiagnostics[0]).toEqual(expect.objectContaining({
      source: 'javascript',
      severity: 'error',
      line: 1,
    }))
  })
})
```

- [ ] **Step 3: Run tests to verify failure**

Run:

```powershell
npm run test -- src/preview/htmlSanitizer.test.js src/preview/codeInstrumenter.test.js
```

Expected: FAIL because both implementation modules are missing.

- [ ] **Step 4: Implement DOMParser-based sanitizer**

Implementation rules:

```js
export function sanitizeHtml(source) {
  const document = new DOMParser().parseFromString(`<body>${source}</body>`, 'text/html')
  const warnings = []

  for (const script of document.body.querySelectorAll('script')) {
    warnings.push({
      source: 'html',
      severity: 'warning',
      code: 'html.scriptTag',
      message: 'Script elements must be moved to the JavaScript editor',
      line: null,
      column: null,
    })
    script.remove()
  }

  for (const element of document.body.querySelectorAll('*')) {
    for (const attribute of [...element.attributes]) {
      if (attribute.name.toLowerCase().startsWith('on')) {
        warnings.push({
          source: 'html',
          severity: 'warning',
          code: 'html.inlineHandler',
          variables: { name: attribute.name },
          message: `Inline handler ${attribute.name} must be moved to the JavaScript editor`,
          line: null,
          column: null,
        })
        element.removeAttribute(attribute.name)
      }
    }
  }

  return { html: document.body.innerHTML, warnings }
}
```

- [ ] **Step 5: Implement Acorn/MagicString transformation**

Parse with:

```js
const ast = parse(source, {
  ecmaVersion: 'latest',
  sourceType: 'script',
  allowAwaitOutsideFunction: true,
  allowReturnOutsideFunction: true,
  locations: true,
})
```

For each `ForStatement`, `ForInStatement`, `ForOfStatement`, `WhileStatement`, and `DoWhileStatement`, insert:

```js
if (__guard()) {
  throw new Error('__PLAYGROUND_TIMEOUT__')
}
```

Use the supplied `guardIdentifier` in place of `__guard`. Insert text without newline characters so original line numbers stay stable. If the final AST node is `ExpressionStatement`, replace exactly that statement with `return (<original expression>)`. Catch Acorn `SyntaxError` and return one positioned diagnostic rather than throwing.

- [ ] **Step 6: Run tests and lint**

Run:

```powershell
npm run test -- src/preview/htmlSanitizer.test.js src/preview/codeInstrumenter.test.js
npm run lint
```

Expected: all tests PASS and ESLint exits 0.

- [ ] **Step 7: Commit**

```powershell
git add src/preview/htmlSanitizer.js src/preview/htmlSanitizer.test.js src/preview/codeInstrumenter.js src/preview/codeInstrumenter.test.js
git commit --only -m "feat: prepare safe playground code" -- src/preview/htmlSanitizer.js src/preview/htmlSanitizer.test.js src/preview/codeInstrumenter.js src/preview/codeInstrumenter.test.js
```

---

### Task 4: Sandboxed preview document and message protocol

**Files:**
- Create: `src/preview/previewDocument.js`
- Create: `src/preview/previewDocument.test.js`
- Create: `src/preview/messageProtocol.js`
- Create: `src/preview/messageProtocol.test.js`
- Create: `src/preview/PreviewPane.jsx`
- Create: `src/preview/PreviewPane.test.jsx`

**Interfaces:**
- Consumes run payload `{ runId, token, html, css, javascript, guardIdentifier, timeoutMs }`.
- Produces: `PREVIEW_DOCUMENT: string`.
- Produces: `createRunIdentity(): RunIdentity`.
- Produces: `createRunDescriptor(preparedProject, identity): RunDescriptor`.
- Produces: `isPreviewEvent(event, iframeWindow, activeRun): boolean`.
- Produces component: `<PreviewPane run={RunDescriptor|null} onEvent={function} labels={object} />`.

- [ ] **Step 1: Write failing protocol tests**

```js
import { describe, expect, it } from 'vitest'
import { createRunDescriptor, createRunIdentity, isPreviewEvent } from './messageProtocol.js'

describe('message protocol', () => {
  it('creates unique run credentials', () => {
    const project = { html: '', css: '', javascript: '2 + 3' }
    const first = createRunDescriptor(project, createRunIdentity())
    const second = createRunDescriptor(project, createRunIdentity())
    expect(first.runId).not.toBe(second.runId)
    expect(first.token).not.toBe(second.token)
    expect(first.timeoutMs).toBe(2000)
  })

  it('accepts only the current iframe, run, token, and message type', () => {
    const frameWindow = {}
    const activeRun = { runId: 'r1', token: 't1' }
    const event = {
      source: frameWindow,
      data: { channel: 'playground', type: 'console', runId: 'r1', token: 't1' },
    }
    expect(isPreviewEvent(event, frameWindow, activeRun)).toBe(true)
    expect(isPreviewEvent({ ...event, source: {} }, frameWindow, activeRun)).toBe(false)
    expect(isPreviewEvent({ ...event, data: { ...event.data, token: 'wrong' } }, frameWindow, activeRun)).toBe(false)
  })
})
```

- [ ] **Step 2: Write failing bootstrap document tests**

```js
import { describe, expect, it } from 'vitest'
import { PREVIEW_DOCUMENT } from './previewDocument.js'

describe('PREVIEW_DOCUMENT', () => {
  it('contains only the controlled bootstrap contract', () => {
    expect(PREVIEW_DOCUMENT).toContain('<!doctype html>')
    expect(PREVIEW_DOCUMENT).toContain("type: 'ready'")
    expect(PREVIEW_DOCUMENT).toContain('new AsyncFunction')
    expect(PREVIEW_DOCUMENT).not.toContain('userHtml')
    expect(PREVIEW_DOCUMENT).not.toContain('userJavascript')
  })
})
```

- [ ] **Step 3: Run tests to verify failure**

Run:

```powershell
npm run test -- src/preview/messageProtocol.test.js src/preview/previewDocument.test.js
```

Expected: FAIL because protocol and document modules do not exist.

- [ ] **Step 4: Implement run identity and validation**

`createRunIdentity` must use `crypto.randomUUID()` for `runId`, `crypto.getRandomValues` for a 128-bit token, generate a JavaScript-safe guard identifier, and set `timeoutMs: 2000`. `createRunDescriptor` combines this identity with only the prepared `html`, `css`, and `javascript` strings.

`isPreviewEvent` allows only:

```js
export const PREVIEW_EVENT_TYPES = new Set([
  'ready',
  'console',
  'runtime-error',
  'unhandled-rejection',
  'result',
  'complete',
])
```

The `ready` event is accepted from the current iframe before credentials are attached; all other events require source, channel, `runId`, and token equality.

- [ ] **Step 5: Implement immutable bootstrap**

`PREVIEW_DOCUMENT` must:

1. create a `<style id="playground-style">`;
2. send `{ channel: 'playground', type: 'ready' }` to `parent`;
3. accept exactly one `run` payload from `parent`;
4. set `document.body.innerHTML` and `style.textContent`;
5. wrap `console.log/info/warn/error`;
6. serialize values with maximum depth 4, maximum 100 object keys/items, circular-reference detection, and readable labels for functions and DOM nodes;
7. register `error` and `unhandledrejection`;
8. execute JavaScript using:

```js
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
const deadline = performance.now() + payload.timeoutMs
const guard = () => performance.now() > deadline
const execute = new AsyncFunction(
  payload.guardIdentifier,
  `"use strict";\n${payload.javascript}\n//# sourceURL=playground-user.js`,
)
const result = await execute(guard)
```

9. post `result` and `complete` messages;
10. convert `__PLAYGROUND_TIMEOUT__` to a structured runtime error without exposing the internal guard name.

- [ ] **Step 6: Implement PreviewPane and its component test**

Test behavior:

```jsx
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PreviewPane } from './PreviewPane.jsx'

describe('PreviewPane', () => {
  it('renders a sandbox without same-origin permission', () => {
    render(<PreviewPane run={null} onEvent={vi.fn()} labels={{ title: 'Preview', reload: 'Reload' }} />)
    const frame = screen.getByTitle('Preview')
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts')
    expect(frame).not.toHaveAttribute('sandbox', expect.stringContaining('allow-same-origin'))
  })
})
```

Implementation requirements:

- `iframe` gets a new React `key={run?.runId || 'empty'}` for every run;
- `srcDoc={PREVIEW_DOCUMENT}`;
- a window `message` listener is registered and removed in `useEffect`;
- after a valid `ready`, post `{ channel: 'playground', type: 'run', ...run }`;
- accepted events call `onEvent(event.data)`;
- reload control recreates the iframe with the same run payload but a new local frame generation.
- “Open separately” opens a full-screen modal containing another sandboxed PreviewPane; it never creates an unsandboxed browser tab.

- [ ] **Step 7: Run preview tests and lint**

Run:

```powershell
npm run test -- src/preview/messageProtocol.test.js src/preview/previewDocument.test.js src/preview/PreviewPane.test.jsx
npm run lint
```

Expected: all tests PASS and ESLint exits 0.

- [ ] **Step 8: Commit**

```powershell
git add src/preview
git commit --only -m "feat: add sandboxed preview runtime" -- src/preview
```

---

### Task 5: CodeMirror editors and Prettier formatting

**Files:**
- Create: `src/editor/editorExtensions.js`
- Create: `src/editor/CodeEditor.jsx`
- Create: `src/editor/CodeEditor.test.jsx`
- Create: `src/editor/EditorGrid.jsx`
- Create: `src/editor/EditorGrid.test.jsx`

**Interfaces:**
- Produces: `formatSource(language, source): Promise<string>`.
- Produces: `collectSyntaxDiagnostics(state, language): RawDiagnostic[]`.
- Produces: `<CodeEditor language value onChange diagnostics reveal onDiagnosticsChange onFormat onRun />`.
- Produces: `<EditorGrid project diagnostics reveal activeEditor onActiveEditorChange onCodeChange onDiagnosticsChange onFormat onRun labels />`.

- [ ] **Step 1: Write failing formatter/editor tests**

```jsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CodeEditor, formatSource } from './CodeEditor.jsx'

describe('CodeEditor', () => {
  it('formats JavaScript with Prettier', async () => {
    await expect(formatSource('javascript', 'const x={a:1}'))
      .resolves.toContain('const x = { a: 1 }')
  })

  it('exposes an accessible editor label', () => {
    render(
      <CodeEditor
        language="html"
        value="<main />"
        onChange={vi.fn()}
        diagnostics={[]}
        reveal={null}
        onDiagnosticsChange={vi.fn()}
        onFormat={vi.fn()}
        onRun={vi.fn()}
      />,
    )
    expect(screen.getByLabelText('HTML code editor')).toBeInTheDocument()
  })
})
```

```jsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EditorGrid } from './EditorGrid.jsx'

it('renders all three desktop editor regions', () => {
  render(
    <EditorGrid
      project={{ html: '', css: '', javascript: '' }}
      diagnostics={[]}
      reveal={null}
      activeEditor="html"
      onActiveEditorChange={vi.fn()}
      onCodeChange={vi.fn()}
      onDiagnosticsChange={vi.fn()}
      onFormat={vi.fn()}
      onRun={vi.fn()}
      labels={{ html: 'HTML', css: 'CSS', javascript: 'JavaScript' }}
    />,
  )
  expect(screen.getByRole('region', { name: 'HTML' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'CSS' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'JavaScript' })).toBeInTheDocument()
})
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm run test -- src/editor`

Expected: FAIL because editor modules do not exist.

- [ ] **Step 3: Implement Prettier language mapping**

Use Prettier standalone and official plugins:

```js
import prettier from 'prettier/standalone'
import babelPlugin from 'prettier/plugins/babel'
import estreePlugin from 'prettier/plugins/estree'
import htmlPlugin from 'prettier/plugins/html'
import postcssPlugin from 'prettier/plugins/postcss'

const formats = {
  html: { parser: 'html', plugins: [htmlPlugin] },
  css: { parser: 'css', plugins: [postcssPlugin] },
  javascript: { parser: 'babel', plugins: [babelPlugin, estreePlugin] },
}

export async function formatSource(language, source) {
  if (!source.trim()) return source
  return prettier.format(source, {
    ...formats[language],
    semi: false,
    singleQuote: true,
  })
}
```

- [ ] **Step 4: Implement CodeMirror wrapper**

Create `EditorView` once in `useEffect`, destroy it on unmount, and synchronize external `value` without recreating the view. Extensions must include:

- `basicSetup` from `codemirror`;
- `html()`, `css()`, or `javascript()`;
- `oneDark`;
- `lintGutter()` and `linter()` mapping diagnostic `from`, `to`, `severity`, and a tooltip containing localized explanation plus original message;
- `collectSyntaxDiagnostics` traversing CodeMirror `syntaxTree(state)` and converting parser error nodes to positioned raw diagnostics;
- `EditorView.updateListener` calling `onChange`;
- the same update listener calls `onDiagnosticsChange(language, diagnostics)` whenever syntax diagnostics change;
- keymaps for `Mod-Shift-f` → `onFormat` and `Mod-Enter` → `onRun`;
- `EditorView.contentAttributes.of({ 'aria-label': '<LANGUAGE> code editor' })`.

Use refs for callbacks so prop changes do not recreate EditorView. When `reveal` targets this editor, dispatch a selection and `EditorView.scrollIntoView(reveal.from, { y: 'center' })`.

- [ ] **Step 5: Implement EditorGrid**

Render three `<section role="region">` elements with stable language headers, per-editor format buttons, error counts, and CodeEditor instances. Keep all three mounted on desktop. On narrow screens CSS hides inactive panels; tab buttons call `onActiveEditorChange(language)`. Filter diagnostics and reveal requests by `source`. Forward `onDiagnosticsChange` with the matching language.

- [ ] **Step 6: Run editor tests and lint**

Run:

```powershell
npm run test -- src/editor
npm run lint
```

Expected: all tests PASS and ESLint exits 0.

- [ ] **Step 7: Commit**

```powershell
git add src/editor
git commit --only -m "feat: add CodeMirror project editors" -- src/editor
```

---

### Task 6: Toolbar, output panel, and application orchestration

**Files:**
- Create: `src/components/Toolbar.jsx`
- Create: `src/components/Toolbar.test.jsx`
- Create: `src/output/OutputPanel.jsx`
- Create: `src/output/OutputPanel.test.jsx`
- Create: `src/App.test.jsx`
- Modify: `src/App.jsx`
- Delete: `src/Editor.jsx`
- Delete: `src/ResultPanel.jsx`

**Interfaces:**
- Consumes all interfaces from Tasks 1–5.
- Produces the integrated application state machine in `App`.

- [ ] **Step 1: Write failing Toolbar and OutputPanel tests**

Toolbar test:

```jsx
import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Toolbar } from './Toolbar.jsx'

it('routes run, language, and autorun controls', async () => {
  const user = userEvent.setup()
  const onRun = vi.fn()
  const onLanguageChange = vi.fn()
  const onAutoRunChange = vi.fn()
  render(
    <Toolbar
      language="ru"
      autoRun
      saveStatus="saved"
      onRun={onRun}
      onFormatAll={vi.fn()}
      onReset={vi.fn()}
      onLanguageChange={onLanguageChange}
      onAutoRunChange={onAutoRunChange}
    />,
  )
  await user.click(screen.getByRole('button', { name: 'Запустить' }))
  await user.selectOptions(screen.getByLabelText('Язык'), 'en')
  await user.click(screen.getByLabelText('Автозапуск'))
  expect(onRun).toHaveBeenCalledOnce()
  expect(onLanguageChange).toHaveBeenCalledWith('en')
  expect(onAutoRunChange).toHaveBeenCalledWith(false)
})
```

Output test:

```jsx
import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { OutputPanel } from './OutputPanel.jsx'

it('opens a diagnostic and shows its repeat count', async () => {
  const user = userEvent.setup()
  const onOpenDiagnostic = vi.fn()
  render(
    <OutputPanel
      language="ru"
      logs={[]}
      diagnostics={[{
        id: 'error-1',
        severity: 'error',
        source: 'javascript',
        explanation: 'Имя “user” не определено',
        message: 'ReferenceError: user is not defined',
        line: 4,
        column: 2,
        count: 3,
      }]}
      result={null}
      onOpenDiagnostic={onOpenDiagnostic}
    />,
  )
  await user.click(screen.getByRole('tab', { name: /Ошибки/ }))
  await user.click(screen.getByRole('button', { name: /Имя “user”/ }))
  expect(screen.getByText('×3')).toBeInTheDocument()
  expect(onOpenDiagnostic).toHaveBeenCalledWith(expect.objectContaining({ id: 'error-1' }))
})
```

- [ ] **Step 2: Run component tests to verify failure**

Run:

```powershell
npm run test -- src/components/Toolbar.test.jsx src/output/OutputPanel.test.jsx
```

Expected: FAIL because components do not exist.

- [ ] **Step 3: Implement Toolbar and OutputPanel**

Toolbar must render:

- save status text;
- `select` with values `ru` and `en`;
- format-all, reset, and run buttons;
- controlled autorun checkbox;
- localized labels from `t`.

OutputPanel must:

- use WAI-ARIA tabs;
- preserve Console log order and repeated entries;
- show one diagnostic button per deduplicated error with `×N`;
- show original error under localized explanation;
- show serialized result or localized empty state;
- call `onOpenDiagnostic(diagnostic)`.

- [ ] **Step 4: Write failing App integration tests**

Test with PreviewPane mocked at module boundary:

```jsx
import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import App from './App.jsx'

vi.mock('./preview/PreviewPane.jsx', () => ({
  PreviewPane: ({ run, onEvent }) => (
    <div>
      <output data-testid="run-id">{run?.runId || ''}</output>
      <button type="button" onClick={() => onEvent({
        type: 'console',
        level: 'log',
        args: ['Привет'],
        runId: run.runId,
      })}>Emit log</button>
    </div>
  ),
}))

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})

it('runs manually and displays preview console events', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Запустить' }))
  expect(screen.getByTestId('run-id')).not.toHaveTextContent('')
  await user.click(screen.getByRole('button', { name: 'Emit log' }))
  expect(screen.getByText('Привет')).toBeInTheDocument()
})
```

Add tests that:

- changing code with autorun enabled waits 600 ms before creating a run;
- changing code with autorun disabled does not run;
- storage writes after 300 ms;
- a new run clears runtime diagnostics and result;
- opening a diagnostic selects the source editor;
- reset preserves current language.

- [ ] **Step 5: Implement App orchestration**

`App` state must contain:

```js
const [initialLoad] = useState(() =>
  loadProject(window.localStorage, navigator.language))
const [project, setProject] = useState(initialLoad.project)
const [run, setRun] = useState(null)
const [logs, setLogs] = useState([])
const [staticDiagnostics, setStaticDiagnostics] = useState({
  html: [],
  css: [],
  javascript: [],
})
const [runtimeDiagnostics, setRuntimeDiagnostics] = useState([])
const [result, setResult] = useState(null)
const [saveStatus, setSaveStatus] = useState('saved')
const [notice, setNotice] = useState(
  initialLoad.recovered ? 'notice.storageRecovered' : null)
```

Required flows:

- code changes update only the matching project field;
- storage effect sets `saving`, waits 300 ms, saves, then sets `saved`;
- autorun effect waits 600 ms and calls one stable `runProject`;
- `runProject` creates a RunIdentity, sanitizes HTML, instruments JavaScript with `identity.guardIdentifier`, clears runtime output, combines static warnings, and creates a RunDescriptor from the prepared code and the same identity only when syntax parsing succeeds;
- CodeEditor syntax updates replace only the matching entry in `staticDiagnostics`;
- preview events append logs, append runtime errors, set result, and trigger diagnostic dedupe;
- format-current and format-all catch Prettier errors without modifying source;
- reset uses `window.confirm`, creates the localized default, and preserves `language`;
- global `keydown` maps `Ctrl+Enter` to run;
- diagnostic navigation updates `activeEditor` and passes a reveal range to CodeEditor.

Delete obsolete `Editor.jsx` and `ResultPanel.jsx` only after integrated tests pass.

- [ ] **Step 6: Run App and component tests**

Run:

```powershell
npm run test -- src/App.test.jsx src/components src/output
npm run lint
```

Expected: all tests PASS and ESLint exits 0.

- [ ] **Step 7: Commit**

```powershell
git add src/App.jsx src/App.test.jsx src/components src/output src/Editor.jsx src/ResultPanel.jsx
git commit --only -m "feat: integrate playground workspace" -- src/App.jsx src/App.test.jsx src/components src/output src/Editor.jsx src/ResultPanel.jsx
```

---

### Task 7: Visual system, responsive layout, resizable workspace, and ErrorBoundary

**Files:**
- Modify: `src/App.css`
- Modify: `src/index.css`
- Create: `src/components/ErrorBoundary.jsx`
- Modify: `src/main.jsx`
- Create: `src/components/ErrorBoundary.test.jsx`

**Interfaces:**
- Consumes rendered class names from Tasks 4–6.
- Produces a responsive layout with CSS breakpoint `899px`.

- [ ] **Step 1: Write failing ErrorBoundary test**

```jsx
import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary.jsx'

function Broken() {
  throw new Error('boom')
}

it('shows a recoverable fallback', async () => {
  const user = userEvent.setup()
  const reload = vi.fn()
  render(
    <ErrorBoundary language="ru" onReload={reload}>
      <Broken />
    </ErrorBoundary>,
  )
  expect(screen.getByRole('alert')).toHaveTextContent('Рабочая область столкнулась с ошибкой')
  await user.click(screen.getByRole('button', { name: 'Перезагрузить' }))
  expect(reload).toHaveBeenCalledOnce()
})
```

- [ ] **Step 2: Run test to verify failure**

Run: `npm run test -- src/components/ErrorBoundary.test.jsx`

Expected: FAIL because `ErrorBoundary.jsx` does not exist.

- [ ] **Step 3: Implement ErrorBoundary and root wiring**

Use a class component because React error boundaries require `getDerivedStateFromError` or `componentDidCatch`. Props are `language`, `onReload`, and `children`. Default `onReload` calls `window.location.reload()`. Wrap `<App />` in `main.jsx`; the boundary may use the browser-detected language before App state loads.

- [ ] **Step 4: Replace template CSS with the approved visual system**

`index.css` must define:

```css
:root {
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #e8edf7;
  background: #070a12;
  font-synthesis: none;
  text-rendering: optimizeLegibility;
}

* { box-sizing: border-box; }
html, body, #root { min-width: 320px; min-height: 100%; margin: 0; }
button, select { font: inherit; }
button:focus-visible, select:focus-visible, [role="tab"]:focus-visible {
  outline: 2px solid #818cf8;
  outline-offset: 2px;
}
```

`App.css` must implement:

- top toolbar with wrapped controls;
- `editor-grid` as `grid-template-columns: repeat(3, minmax(0, 1fr))`;
- workspace rows driven by CSS custom property `--editor-ratio`;
- an accessible horizontal resize handle using pointer events and arrow keys;
- preview chrome, white preview canvas, and output drawer;
- diagnostic severity colors and hover cards;
- empty states;
- minimum 44 px touch targets on narrow screens;
- `@media (max-width: 899px)` hiding inactive editor panels and showing language tabs;
- `prefers-reduced-motion`;
- high-contrast focus states.

- [ ] **Step 5: Implement resize behavior**

In `App`, the separator has `role="separator"`, `aria-orientation="horizontal"`, `aria-valuemin="30"`, `aria-valuemax="75"`, and `aria-valuenow={project.splitRatio}`. Pointer movement clamps the ratio to 30–75. ArrowUp/ArrowDown adjust by 2 and persist through project storage.

- [ ] **Step 6: Run tests, lint, and build**

Run:

```powershell
npm run test
npm run lint
npm run build
```

Expected: all tests PASS, ESLint exits 0, and Vite produces `dist/`.

- [ ] **Step 7: Commit**

```powershell
git add src/App.css src/index.css src/components/ErrorBoundary.jsx src/components/ErrorBoundary.test.jsx src/main.jsx
git commit --only -m "feat: polish responsive playground layout" -- src/App.css src/index.css src/components/ErrorBoundary.jsx src/components/ErrorBoundary.test.jsx src/main.jsx
```

---

### Task 8: Browser verification, accessibility pass, and documentation

**Files:**
- Modify: `README.md`
- Modify only if verification finds defects: files introduced in Tasks 1–7.

**Interfaces:**
- Verifies the complete application against the design acceptance criteria.

- [ ] **Step 1: Start the production-equivalent local app**

Run:

```powershell
npm run build
npm run preview -- --host 127.0.0.1
```

Expected: Vite reports a local preview URL and the process remains running.

- [ ] **Step 2: Verify the desktop workflow in the in-app browser**

At a viewport at least 1280×800, verify:

1. all three editors are visible;
2. entering `document.body.textContent = 'Привет'` shows `Привет` in Preview;
3. entering `console.log('Привет')` shows one Console entry and leaves visual output governed by DOM code;
4. entering `user()` shows one localized error and its original English message;
5. causing the same error three times shows one item with `×3`;
6. repeated `console.log` calls remain repeated;
7. `2 + 3` shows result `5`;
8. language switching updates labels without reload;
9. `Ctrl+Shift+F` formats the active editor;
10. disabling autorun prevents delayed runs while `Ctrl+Enter` still runs;
11. refreshing restores project and settings;
12. dragging and keyboard-adjusting the separator changes and persists the ratio.

- [ ] **Step 3: Verify sandbox and failure behavior**

Verify:

1. `<script>document.body.textContent='bad'</script>` in HTML is removed and produces a warning;
2. `onclick="while(true){}"` is removed and produces a warning;
3. `while(true){}` in JavaScript stops with the localized timeout error;
4. rejected Promises appear under Errors;
5. reset requires confirmation and preserves language;
6. iframe sandbox attribute is exactly `allow-scripts`;
7. stale messages from a previous run do not change current output.

- [ ] **Step 4: Verify responsive and keyboard behavior**

At 390×844, verify:

- language tabs replace the three-column layout;
- only the active editor is visible;
- Preview remains below the editor;
- Toolbar controls wrap without horizontal page scrolling;
- all controls are reachable by Tab;
- focus is visible;
- selecting an error opens the correct language tab and focuses the marked range.

- [ ] **Step 5: Update README with exact product behavior**

README must include:

- product description;
- `npm install`, `npm run dev`, `npm run test`, `npm run lint`, `npm run build`;
- HTML/CSS/JavaScript usage examples;
- standard distinction between Console and Preview;
- keyboard shortcuts;
- local autosave behavior;
- sandbox limitations, including no npm imports, JSX, `<script>`, or inline handlers in version 1.

- [ ] **Step 6: Run final verification from a clean command invocation**

Run:

```powershell
npm run lint
npm run test
npm run build
git diff --check
```

Expected: lint exits 0, every test passes, Vite builds successfully, and `git diff --check` prints no whitespace errors.

- [ ] **Step 7: Commit documentation and any verified fixes**

```powershell
git add README.md
git commit --only -m "docs: document HTML CSS JS playground" -- README.md
```

- [ ] **Step 8: Request final code review**

Invoke `superpowers:requesting-code-review` against the complete implementation. Resolve only verified findings, rerun Step 6, then invoke `superpowers:verification-before-completion` before reporting completion.
