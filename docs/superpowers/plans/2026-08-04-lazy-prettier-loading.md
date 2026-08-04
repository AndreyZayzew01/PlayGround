# Lazy Prettier Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Убрать Prettier из начального JavaScript-бандла и загружать только форматтер и парсеры запрошенного языка, не меняя поведение ручного и автоматического форматирования.

**Architecture:** Форматирование переносится из React-компонента в `src/editor/formatSource.js`. Модуль использует динамические импорты, общий кэш Promise для `prettier/standalone` и отдельный кэш среды каждого языка; отклонённые Promise удаляются для возможности повторной попытки.

**Tech Stack:** React 19, Vite 7, Vitest 4, Prettier 3, JavaScript ESM, PowerShell для проверки сборки.

## Global Constraints

- Сохранить интерфейс `formatSource(language, source)`.
- Сохранить настройки Prettier `semi: false` и `singleQuote: true`.
- Не добавлять кнопки, индикаторы загрузки и другие элементы интерфейса.
- Не менять автозапуск, сохранение проекта и поведение редакторов.
- Пустой или состоящий из пробелов исходный код возвращать без загрузки Prettier.
- Начальный JavaScript-файл после production-сборки должен занимать не более 1 219 946 байт.
- Prettier и его парсеры не должны быть статическими зависимостями entry-чанка.
- Ошибку ручного форматирования показывать пользователю, ошибку автоформатирования оставлять без уведомления.
- Устаревший асинхронный результат не должен заменять более новый пользовательский код.

---

## File Structure

- Create: `react-js-playground/src/editor/formatSource.js` — загрузка, кэширование и вызов Prettier.
- Create: `react-js-playground/src/editor/formatSource.test.js` — проверка результатов форматирования и публичного контракта.
- Create: `react-js-playground/src/editor/formatSource.loading.test.js` — изолированные mock-проверки загрузки и кэша модулей.
- Modify: `react-js-playground/src/editor/CodeEditor.jsx` — удалить зависимости и ответственность форматтера.
- Modify: `react-js-playground/src/editor/CodeEditor.test.jsx` — оставить только тесты редактора.
- Modify: `react-js-playground/src/App.jsx` — импортировать форматтер из нового модуля.
- Modify: `react-js-playground/src/App.test.jsx` — направить существующие шпионы на новый модуль.
- Modify: `react-js-playground/vite.config.js` — убрать принудительное eager-prebundle подключение Prettier.

### Task 1: Контракт форматтера и языковые результаты

**Files:**
- Create: `react-js-playground/src/editor/formatSource.test.js`
- Create: `react-js-playground/src/editor/formatSource.js`

**Interfaces:**
- Consumes: ESM-модули `prettier/standalone`, `prettier/plugins/html`, `prettier/plugins/postcss`, `prettier/plugins/babel`, `prettier/plugins/estree`.
- Produces: `async function formatSource(language: 'html' | 'css' | 'javascript', source: string): Promise<string>`.

- [ ] **Step 1: Написать падающие контрактные тесты**

Создать `src/editor/formatSource.test.js`:

```js
import { describe, expect, it } from 'vitest'
import { formatSource } from './formatSource.js'

describe('formatSource', () => {
  it.each([
    ['html', '<main><div>Hello</div></main>', '<div>Hello</div>'],
    ['css', '.card{color:red}', 'color: red;'],
    ['javascript', 'const value={answer:42}', 'const value = { answer: 42 }'],
  ])('formats %s source with its language parser', async (language, source, expected) => {
    await expect(formatSource(language, source)).resolves.toContain(expected)
  })

  it.each(['', '   ', '\n\t'])('returns blank source unchanged', async (source) => {
    await expect(formatSource('javascript', source)).resolves.toBe(source)
  })

  it('rejects an unsupported language with a readable error', async () => {
    await expect(formatSource('typescript', 'const value: number = 1'))
      .rejects.toThrow('Unsupported formatter language: typescript')
  })
})
```

- [ ] **Step 2: Запустить тест и подтвердить ожидаемое падение**

Run: `cd react-js-playground; npm test -- src/editor/formatSource.test.js`

Expected: FAIL с ошибкой разрешения отсутствующего модуля `./formatSource.js`.

- [ ] **Step 3: Реализовать минимальный ленивый форматтер**

Создать `src/editor/formatSource.js`:

```js
const formatDefinitions = {
  html: {
    parser: 'html',
    loadPlugins: async () => [
      normalizeModule(await import('prettier/plugins/html')),
    ],
  },
  css: {
    parser: 'css',
    loadPlugins: async () => [
      normalizeModule(await import('prettier/plugins/postcss')),
    ],
  },
  javascript: {
    parser: 'babel',
    loadPlugins: async () => {
      const [babel, estree] = await Promise.all([
        import('prettier/plugins/babel'),
        import('prettier/plugins/estree'),
      ])
      return [normalizeModule(babel), normalizeModule(estree)]
    },
  },
}

let prettierPromise = null
const runtimePromises = new Map()

function normalizeModule(module) {
  return module.default ?? module
}

function loadPrettier() {
  if (prettierPromise) return prettierPromise

  const pending = import('prettier/standalone')
    .then(normalizeModule)
    .catch((error) => {
      if (prettierPromise === pending) prettierPromise = null
      throw error
    })
  prettierPromise = pending
  return pending
}

function loadRuntime(language) {
  const definition = formatDefinitions[language]
  if (!definition) {
    return Promise.reject(
      new Error(`Unsupported formatter language: ${language}`),
    )
  }
  if (runtimePromises.has(language)) return runtimePromises.get(language)

  const pending = Promise.all([
    loadPrettier(),
    definition.loadPlugins(),
  ])
    .then(([prettier, plugins]) => ({
      prettier,
      parser: definition.parser,
      plugins,
    }))
    .catch((error) => {
      if (runtimePromises.get(language) === pending) {
        runtimePromises.delete(language)
      }
      throw error
    })
  runtimePromises.set(language, pending)
  return pending
}

export async function formatSource(language, source) {
  if (!source.trim()) return source

  const { prettier, parser, plugins } = await loadRuntime(language)
  return prettier.format(source, {
    parser,
    plugins,
    semi: false,
    singleQuote: true,
  })
}
```

- [ ] **Step 4: Запустить контрактные тесты**

Run: `cd react-js-playground; npm test -- src/editor/formatSource.test.js`

Expected: PASS, 7 тестовых случаев проходят.

- [ ] **Step 5: Зафиксировать контракт форматтера**

```powershell
git add react-js-playground/src/editor/formatSource.js react-js-playground/src/editor/formatSource.test.js
git commit -m "feat: добавить ленивый форматтер исходного кода"
```

### Task 2: Кэширование и восстановление после ошибки загрузки

**Files:**
- Create: `react-js-playground/src/editor/formatSource.loading.test.js`

**Interfaces:**
- Consumes: `formatSource(language, source)` и внутреннее состояние кэша, изолируемое через `vi.resetModules()`.
- Produces: регрессионные тесты последовательных, конкурентных и повторных после ошибки вызовов.

- [ ] **Step 1: Добавить изолированные mock-тесты загрузки**

Создать `src/editor/formatSource.loading.test.js`:

```js
import { beforeEach, describe, expect, it, vi } from 'vitest'

const loaderState = vi.hoisted(() => ({
  format: vi.fn(async (source) => `formatted:${source}`),
  standaloneReads: 0,
  htmlReads: 0,
  htmlFailures: 0,
}))

vi.mock('prettier/standalone', () => ({
  get default() {
    loaderState.standaloneReads += 1
    return { format: loaderState.format }
  },
}))

vi.mock('prettier/plugins/html', () => ({
  get default() {
    loaderState.htmlReads += 1
    if (loaderState.htmlFailures > 0) {
      loaderState.htmlFailures -= 1
      throw new Error('temporary html loader failure')
    }
    return { name: 'html-plugin' }
  },
}))

vi.mock('prettier/plugins/postcss', () => ({ default: { name: 'postcss-plugin' } }))
vi.mock('prettier/plugins/babel', () => ({ default: { name: 'babel-plugin' } }))
vi.mock('prettier/plugins/estree', () => ({ default: { name: 'estree-plugin' } }))

async function freshFormatter() {
  vi.resetModules()
  return import('./formatSource.js')
}

describe('formatSource loading', () => {
  beforeEach(() => {
    loaderState.format.mockClear()
    loaderState.standaloneReads = 0
    loaderState.htmlReads = 0
    loaderState.htmlFailures = 0
  })

  it('does not load Prettier for blank source', async () => {
    const { formatSource: freshFormatSource } = await freshFormatter()

    await expect(freshFormatSource('html', '   ')).resolves.toBe('   ')
    expect(loaderState.standaloneReads).toBe(0)
    expect(loaderState.htmlReads).toBe(0)
  })

  it('reuses one runtime for sequential and concurrent formatting', async () => {
    const { formatSource: freshFormatSource } = await freshFormatter()

    await Promise.all([
      freshFormatSource('html', '<main>one</main>'),
      freshFormatSource('html', '<main>two</main>'),
    ])
    await freshFormatSource('html', '<main>three</main>')

    expect(loaderState.standaloneReads).toBe(1)
    expect(loaderState.htmlReads).toBe(1)
    expect(loaderState.format).toHaveBeenCalledTimes(3)
  })

  it('clears a failed runtime so the next call can retry', async () => {
    const { formatSource: freshFormatSource } = await freshFormatter()
    loaderState.htmlFailures = 1

    await expect(freshFormatSource('html', '<main>first</main>'))
      .rejects.toThrow('temporary html loader failure')
    await expect(freshFormatSource('html', '<main>second</main>'))
      .resolves.toBe('formatted:<main>second</main>')

    expect(loaderState.htmlReads).toBe(2)
  })
})
```

- [ ] **Step 2: Запустить тесты кэша и подтвердить результат**

Run: `cd react-js-playground; npm test -- src/editor/formatSource.test.js src/editor/formatSource.loading.test.js`

Expected: PASS; запуск содержит проверки короткого пути, одного чтения модулей и повторной попытки.

- [ ] **Step 3: Проверить стиль нового модуля и тестов**

Run: `cd react-js-playground; npm run lint -- src/editor/formatSource.js src/editor/formatSource.test.js src/editor/formatSource.loading.test.js`

Expected: PASS без ESLint errors.

- [ ] **Step 4: Зафиксировать проверки кэша**

```powershell
git add react-js-playground/src/editor/formatSource.loading.test.js
git commit -m "test: проверить кэш ленивого форматтера"
```

### Task 3: Переключение приложения на новый модуль

**Files:**
- Modify: `react-js-playground/src/editor/CodeEditor.jsx:1-32`
- Modify: `react-js-playground/src/editor/CodeEditor.test.jsx:1-35`
- Modify: `react-js-playground/src/App.jsx:1-7`
- Modify: `react-js-playground/src/App.test.jsx:1-8,922-1071`
- Modify: `react-js-playground/vite.config.js:5-8`

**Interfaces:**
- Consumes: `formatSource(language, source)` из `src/editor/formatSource.js`.
- Produces: приложение без статических импортов Prettier в React-графе и без принудительного `optimizeDeps.include`.

- [ ] **Step 1: Направить App-тесты на новый модуль и подтвердить падение**

В `src/App.test.jsx` заменить:

```js
import * as CodeEditorModule from './editor/CodeEditor.jsx'
```

на:

```js
import * as FormatSourceModule from './editor/formatSource.js'
```

Во всех тестах форматирования заменить `CodeEditorModule` на `FormatSourceModule`.

Run: `cd react-js-playground; npm test -- src/App.test.jsx`

Expected: FAIL, потому что `App.jsx` пока продолжает использовать экспорт из `CodeEditor.jsx`, а шпионы нового модуля не перехватывают вызовы.

- [ ] **Step 2: Переключить production-код на новый импорт**

В `src/App.jsx` заменить:

```js
import { formatSource } from './editor/CodeEditor.jsx'
```

на:

```js
import { formatSource } from './editor/formatSource.js'
```

Из `src/editor/CodeEditor.jsx` удалить пять статических импортов Prettier, объект `formats` и экспортируемую функцию `formatSource`, оставив `const noop = () => {}` непосредственно после импортов `editorExtensions.js`.

В `src/editor/CodeEditor.test.jsx` заменить:

```js
import { CodeEditor, formatSource } from './CodeEditor.jsx'
```

на:

```js
import { CodeEditor } from './CodeEditor.jsx'
```

и удалить тест `formats JavaScript with Prettier`, потому что контракт теперь покрыт `formatSource.test.js`.

- [ ] **Step 3: Убрать принудительное eager-prebundle форматтера**

В `vite.config.js` удалить целиком:

```js
optimizeDeps: {
  include: ['prettier/standalone', 'prettier/plugins/babel', 'prettier/plugins/estree', 'prettier/plugins/html', 'prettier/plugins/postcss'],
},
```

Итоговый конфиг сохраняет `plugins: [react()]` и существующий блок `test`.

- [ ] **Step 4: Запустить связанные тесты**

Run: `cd react-js-playground; npm test -- src/editor/CodeEditor.test.jsx src/editor/formatSource.test.js src/editor/formatSource.loading.test.js src/App.test.jsx`

Expected: PASS; все проверки редактора, форматтера и приложения проходят.

- [ ] **Step 5: Проверить отсутствие статических импортов Prettier**

Run: `rg -n "^import .*prettier|from 'prettier" react-js-playground/src react-js-playground/vite.config.js`

Expected: команда не выводит совпадений; динамические `import('prettier/...')` остаются только в `src/editor/formatSource.js`.

- [ ] **Step 6: Зафиксировать интеграцию**

```powershell
git add react-js-playground/src/App.jsx react-js-playground/src/App.test.jsx react-js-playground/src/editor/CodeEditor.jsx react-js-playground/src/editor/CodeEditor.test.jsx react-js-playground/vite.config.js
git commit -m "refactor: подключить форматтер по требованию"
```

### Task 4: Полная проверка и размер production-бандла

**Files:**
- Verify: `react-js-playground/dist/.vite/manifest.json`
- Verify: `react-js-playground/dist/assets/*.js`

**Interfaces:**
- Consumes: итоговый Vite-граф динамических импортов.
- Produces: подтверждение критериев приёмки без изменения production-кода.

- [ ] **Step 1: Запустить полный набор тестов**

Run: `cd react-js-playground; npm test`

Expected: PASS, не менее существующих 251 тестов плюс новые тесты форматтера.

- [ ] **Step 2: Запустить полный линтер**

Run: `cd react-js-playground; npm run lint`

Expected: PASS без ESLint errors.

- [ ] **Step 3: Собрать приложение с manifest**

Run: `cd react-js-playground; npm run build -- --manifest`

Expected: Vite создаёт `dist/index.html`, `dist/.vite/manifest.json`, entry-файлы и отдельные динамические JS-чанки Prettier. Предупреждение о рекомендуемой версии Node или чанке больше 500 КБ не считается ошибкой сборки.

- [ ] **Step 4: Измерить entry-файл и проверить динамические чанки**

Run из `react-js-playground`:

```powershell
$manifest = Get-Content -Raw dist/.vite/manifest.json | ConvertFrom-Json -AsHashtable
$entry = $manifest['index.html']
$entryFile = Join-Path dist $entry.file
$entrySize = (Get-Item $entryFile).Length
$dynamicFiles = $entry.dynamicImports | ForEach-Object { $manifest[$_].file }
[pscustomobject]@{
  Entry = $entry.file
  EntryBytes = $entrySize
  MeetsLimit = $entrySize -le 1219946
  DynamicChunks = ($dynamicFiles -join ', ')
}
if ($entrySize -gt 1219946) { exit 1 }
```

Expected: `MeetsLimit` равно `True`, `EntryBytes` не больше `1219946`, а `DynamicChunks` содержит отдельные файлы, достижимые через динамические импорты форматтера.

- [ ] **Step 5: Проверить приложение в браузере**

Run: `cd react-js-playground; npm run dev -- --host 127.0.0.1`

Открыть `http://127.0.0.1:5173/` и проверить:

1. До первого форматирования Network не содержит загруженных JS-чанков `standalone`, `html`, `postcss`, `babel` и `estree`.
2. Форматирование HTML загружает HTML-парсер и меняет только HTML.
3. Форматирование CSS загружает PostCSS-парсер и меняет только CSS.
4. Форматирование JavaScript загружает Babel и Estree и применяет `semi: false`, `singleQuote: true`.
5. Автоформатирование при уходе фокуса работает без уведомления об ошибке.
6. Повторное форматирование не создаёт повторных запросов тех же чанков.

Expected: все шесть проверок проходят, редакторы, предпросмотр и консоль продолжают работать.

- [ ] **Step 6: Зафиксировать только необходимые финальные корректировки**

Если проверка не потребовала изменений, новый коммит не создавать. Если потребовалась конкретная корректировка, повторить Steps 1–5, затем выполнить:

```powershell
git add react-js-playground
git commit -m "fix: завершить ленивую загрузку форматтера"
```
