# JavaScript-Only Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить сохраняемый режим «Только JavaScript», в котором большой JavaScript-редактор и панель вывода занимают всю ширину, а стандартный HTML/CSS/JS-интерфейс возвращается одной кнопкой.

**Architecture:** Поле `workspaceMode` становится частью существующей модели проекта и нормализуется при загрузке из `localStorage`. `App` управляет переключением, видимым набором форматируемых редакторов и классами компоновки; `Toolbar` и `EditorGrid` остаются презентационными компонентами. `PreviewPane` не размонтируется в JavaScript-режиме, а скрывается CSS, поэтому sandboxed runner продолжает передавать Console, ошибки и результат.

**Tech Stack:** React 19, CodeMirror 6, Vite 7, Vitest 4, Testing Library, CSS Grid, GitHub Actions Pages.

## Global Constraints

- Режимы имеют точные значения `web` и `javascript`.
- Переключение режима не изменяет HTML, CSS, JavaScript, `editorWidths`, `previewWidth` или `splitRatio`.
- В JavaScript-режиме `activeEditor` равен `javascript`.
- Старые сохранения и неизвестные значения режима открываются как `web`.
- В JavaScript-режиме «Форматировать всё» форматирует только JavaScript.
- `PreviewPane` остаётся смонтированным, но HTML, CSS, Preview и вертикальные разделители не видимы и не входят в accessibility tree.
- Панель Console/Errors/Result остаётся полнофункциональной и занимает всю ширину.
- Русские подписи: `Только JS` и `HTML + CSS + JS`; английские: `JS only` и `HTML + CSS + JS`.
- Существующий безопасный runtime, автозапуск, горячие клавиши и обработка ошибок не меняются.
- После полного verification gate изменения отправляются в `origin/main`, затем проверяется GitHub Pages.

---

## File Structure

- Create: `react-js-playground/src/project/workspaceMode.js` — константы и нормализация режима.
- Create: `react-js-playground/src/project/workspaceMode.test.js` — контракт нормализации.
- Modify: `react-js-playground/src/project/defaultProject.js` — режим по умолчанию.
- Modify: `react-js-playground/src/project/projectStorage.js` — миграция старых сохранений.
- Modify: `react-js-playground/src/project/projectStorage.test.js` — round-trip и восстановление режима.
- Modify: `react-js-playground/src/i18n/i18n.js` — подписи переключателя.
- Modify: `react-js-playground/src/i18n/i18n.test.js` — локализация.
- Modify: `react-js-playground/src/components/Toolbar.jsx` — доступная кнопка режима.
- Modify: `react-js-playground/src/components/Toolbar.test.jsx` — маршрутизация переключения.
- Modify: `react-js-playground/src/editor/EditorGrid.jsx` — одиночная JS-панель без tabs/resizers.
- Modify: `react-js-playground/src/editor/EditorGrid.test.jsx` — доступность и отсутствие скрытых панелей.
- Modify: `react-js-playground/src/App.jsx` — orchestration, reset, formatting и output layout.
- Modify: `react-js-playground/src/App.test.jsx` — интеграционные сценарии режима и runner.
- Modify: `react-js-playground/src/App.css` — полноширинная desktop/mobile компоновка.
- Modify: `react-js-playground/src/App.styles.test.js` — CSS-регрессии.
- Modify: `react-js-playground/README.md` — инструкция пользователя.

---

### Task 1: Модель и хранение режима

**Files:**
- Create: `react-js-playground/src/project/workspaceMode.js`
- Create: `react-js-playground/src/project/workspaceMode.test.js`
- Modify: `react-js-playground/src/project/defaultProject.js`
- Modify: `react-js-playground/src/project/projectStorage.js`
- Modify: `react-js-playground/src/project/projectStorage.test.js`

**Interfaces:**
- Produces: `WORKSPACE_MODE_WEB`, `WORKSPACE_MODE_JAVASCRIPT`, `normalizeWorkspaceMode(value): 'web' | 'javascript'`.
- Produces: `createDefaultProject(language).workspaceMode === 'web'`.
- Consumes: version-1 saved projects, including projects without `workspaceMode`.

- [ ] **Step 1: Написать падающие тесты нормализации и миграции**

Создать `src/project/workspaceMode.test.js`:

```js
import { describe, expect, it } from 'vitest'
import {
  normalizeWorkspaceMode,
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_WEB,
} from './workspaceMode.js'

describe('workspaceMode', () => {
  it.each([
    [WORKSPACE_MODE_WEB, WORKSPACE_MODE_WEB],
    [WORKSPACE_MODE_JAVASCRIPT, WORKSPACE_MODE_JAVASCRIPT],
    ['unknown', WORKSPACE_MODE_WEB],
    [undefined, WORKSPACE_MODE_WEB],
  ])('normalizes %s to %s', (value, expected) => {
    expect(normalizeWorkspaceMode(value)).toBe(expected)
  })
})
```

Добавить в `projectStorage.test.js`:

```js
it('migrates a project without a workspace mode to web mode', () => {
  const legacy = createDefaultProject('en')
  delete legacy.workspaceMode
  legacy.javascript = 'console.log(42)'
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy))

  const result = loadProject(window.localStorage, 'en-US')

  expect(result.recovered).toBe(false)
  expect(result.project.javascript).toBe('console.log(42)')
  expect(result.project.workspaceMode).toBe('web')
})

it('repairs an unknown workspace mode without discarding code', () => {
  const saved = {
    ...createDefaultProject('en'),
    workspaceMode: 'broken',
    html: '<main>Keep me</main>',
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))

  const result = loadProject(window.localStorage, 'en-US')

  expect(result.recovered).toBe(false)
  expect(result.project.html).toBe('<main>Keep me</main>')
  expect(result.project.workspaceMode).toBe('web')
})
```

- [ ] **Step 2: Подтвердить ожидаемое падение**

Run:

```powershell
cd react-js-playground
npm test -- src/project/workspaceMode.test.js src/project/projectStorage.test.js
```

Expected: FAIL, потому что `workspaceMode.js` отсутствует и default project ещё не содержит `workspaceMode`.

- [ ] **Step 3: Реализовать минимальный контракт режима**

Создать `src/project/workspaceMode.js`:

```js
export const WORKSPACE_MODE_WEB = 'web'
export const WORKSPACE_MODE_JAVASCRIPT = 'javascript'

const workspaceModes = new Set([
  WORKSPACE_MODE_WEB,
  WORKSPACE_MODE_JAVASCRIPT,
])

export function normalizeWorkspaceMode(value) {
  return workspaceModes.has(value) ? value : WORKSPACE_MODE_WEB
}
```

В `defaultProject.js` импортировать `WORKSPACE_MODE_WEB` и добавить в возвращаемый объект:

```js
workspaceMode: WORKSPACE_MODE_WEB,
```

В `projectStorage.js` импортировать `normalizeWorkspaceMode` и добавить в нормализованный проект после `...saved`:

```js
workspaceMode: normalizeWorkspaceMode(saved.workspaceMode),
```

Не добавлять `workspaceMode` в `isProject`: старые version-1 проекты должны пройти структурную проверку и мигрировать без удаления.

- [ ] **Step 4: Проверить модель и storage**

Run:

```powershell
cd react-js-playground
npm test -- src/project/workspaceMode.test.js src/project/projectStorage.test.js
```

Expected: PASS; default project, round-trip, legacy migration и повреждённое значение используют корректный режим.

- [ ] **Step 5: Зафиксировать модель**

```powershell
git add react-js-playground/src/project/workspaceMode.js react-js-playground/src/project/workspaceMode.test.js react-js-playground/src/project/defaultProject.js react-js-playground/src/project/projectStorage.js react-js-playground/src/project/projectStorage.test.js
git commit -m "feat: сохранить режим рабочего пространства"
```

---

### Task 2: Переключатель режима в Toolbar

**Files:**
- Modify: `react-js-playground/src/i18n/i18n.js`
- Modify: `react-js-playground/src/i18n/i18n.test.js`
- Modify: `react-js-playground/src/components/Toolbar.jsx`
- Modify: `react-js-playground/src/components/Toolbar.test.jsx`

**Interfaces:**
- Consumes: `workspaceMode: 'web' | 'javascript'`.
- Produces: `onWorkspaceModeChange(nextMode)` и кнопка с `aria-pressed`.

- [ ] **Step 1: Написать падающие тесты кнопки и локализации**

Во всех существующих render-вызовах `Toolbar` передать:

```jsx
workspaceMode="web"
onWorkspaceModeChange={vi.fn()}
```

Добавить в `Toolbar.test.jsx`:

```jsx
it('switches between web and JavaScript-only modes', async () => {
  const user = userEvent.setup()
  const onWorkspaceModeChange = vi.fn()
  const { rerender } = render(
    <Toolbar
      language="ru"
      workspaceMode="web"
      autoRun
      autoFormat={false}
      saveStatus="saved"
      onRun={vi.fn()}
      onFormatAll={vi.fn()}
      onReset={vi.fn()}
      onLanguageChange={vi.fn()}
      onAutoRunChange={vi.fn()}
      onAutoFormatChange={vi.fn()}
      onWorkspaceModeChange={onWorkspaceModeChange}
    />,
  )

  const jsOnly = screen.getByRole('button', { name: 'Только JS' })
  expect(jsOnly).toHaveAttribute('aria-pressed', 'false')
  await user.click(jsOnly)
  expect(onWorkspaceModeChange).toHaveBeenCalledWith('javascript')

  rerender(
    <Toolbar
      language="ru"
      workspaceMode="javascript"
      autoRun
      autoFormat={false}
      saveStatus="saved"
      onRun={vi.fn()}
      onFormatAll={vi.fn()}
      onReset={vi.fn()}
      onLanguageChange={vi.fn()}
      onAutoRunChange={vi.fn()}
      onAutoFormatChange={vi.fn()}
      onWorkspaceModeChange={onWorkspaceModeChange}
    />,
  )

  const webMode = screen.getByRole('button', { name: 'HTML + CSS + JS' })
  expect(webMode).toHaveAttribute('aria-pressed', 'true')
  await user.click(webMode)
  expect(onWorkspaceModeChange).toHaveBeenLastCalledWith('web')
})
```

Добавить в `i18n.test.js`:

```js
expect(t('ru', 'toolbar.javascriptMode')).toBe('Только JS')
expect(t('ru', 'toolbar.webMode')).toBe('HTML + CSS + JS')
expect(t('en', 'toolbar.javascriptMode')).toBe('JS only')
expect(t('en', 'toolbar.webMode')).toBe('HTML + CSS + JS')
```

- [ ] **Step 2: Подтвердить падение новых UI-тестов**

Run:

```powershell
cd react-js-playground
npm test -- src/components/Toolbar.test.jsx src/i18n/i18n.test.js
```

Expected: FAIL: новых переводов и кнопки пока нет.

- [ ] **Step 3: Добавить переводы и кнопку**

В русскую секцию `i18n.js` добавить:

```js
'toolbar.javascriptMode': 'Только JS',
'toolbar.webMode': 'HTML + CSS + JS',
```

В английскую секцию добавить:

```js
'toolbar.javascriptMode': 'JS only',
'toolbar.webMode': 'HTML + CSS + JS',
```

В `Toolbar.jsx` импортировать константы:

```js
import {
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_WEB,
} from '../project/workspaceMode.js'
```

Добавить `workspaceMode` после `language` и `onWorkspaceModeChange` после `onAutoFormatChange` в props-сигнатуру `Toolbar`, затем перед кнопкой форматирования добавить:

```jsx
<button
  type="button"
  aria-pressed={workspaceMode === WORKSPACE_MODE_JAVASCRIPT}
  onClick={() => onWorkspaceModeChange(
    workspaceMode === WORKSPACE_MODE_JAVASCRIPT
      ? WORKSPACE_MODE_WEB
      : WORKSPACE_MODE_JAVASCRIPT,
  )}
>
  {t(
    language,
    workspaceMode === WORKSPACE_MODE_JAVASCRIPT
      ? 'toolbar.webMode'
      : 'toolbar.javascriptMode',
  )}
</button>
```

- [ ] **Step 4: Проверить Toolbar и i18n**

Run:

```powershell
cd react-js-playground
npm test -- src/components/Toolbar.test.jsx src/i18n/i18n.test.js
npm run lint -- src/components/Toolbar.jsx src/components/Toolbar.test.jsx src/i18n/i18n.js src/i18n/i18n.test.js
```

Expected: PASS без ESLint errors.

- [ ] **Step 5: Зафиксировать переключатель**

```powershell
git add react-js-playground/src/components/Toolbar.jsx react-js-playground/src/components/Toolbar.test.jsx react-js-playground/src/i18n/i18n.js react-js-playground/src/i18n/i18n.test.js
git commit -m "feat: добавить переключатель режима JavaScript"
```

---

### Task 3: Одиночная панель JavaScript в EditorGrid

**Files:**
- Modify: `react-js-playground/src/editor/EditorGrid.jsx`
- Modify: `react-js-playground/src/editor/EditorGrid.test.jsx`
- Modify: `react-js-playground/src/App.css`
- Modify: `react-js-playground/src/App.styles.test.js`

**Interfaces:**
- Consumes: `workspaceMode`.
- Produces: стандартная resizable grid для `web` и один `region` JavaScript без tablist/vertical separators для `javascript`.

- [ ] **Step 1: Написать падающий компонентный тест JS-компоновки**

Добавить `workspaceMode: 'web'` в общий объект `props` в `EditorGrid.test.jsx`, затем добавить:

```jsx
it('renders only a full-width JavaScript region in JavaScript mode', () => {
  const view = render(
    <EditorGrid
      {...props}
      workspaceMode="javascript"
      activeEditor="javascript"
    />,
  )

  expect(screen.getByRole('region', { name: 'JavaScript' })).toBeInTheDocument()
  expect(screen.getByLabelText('JAVASCRIPT code editor')).toBeInTheDocument()
  expect(screen.queryByRole('tabpanel', { name: 'HTML' })).not.toBeInTheDocument()
  expect(screen.queryByRole('tabpanel', { name: 'CSS' })).not.toBeInTheDocument()
  expect(screen.queryByRole('tablist', { name: 'Editors' })).not.toBeInTheDocument()
  expect(screen.queryByRole('separator')).not.toBeInTheDocument()
  expect(view.container.querySelector('.editor-grid'))
    .toHaveClass('editor-grid--javascript')
})
```

В `App.styles.test.js` добавить:

```js
it('gives the JavaScript-only editor one full-width column', () => {
  expect(appCss).toMatch(
    /\.editor-grid\.editor-grid--javascript\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)[^}]*row-gap:\s*0/,
  )
  expect(appCss).toMatch(
    /\.editor-grid--javascript \.editor-grid__panels--single\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/,
  )
})
```

- [ ] **Step 2: Подтвердить падение EditorGrid-тестов**

Run:

```powershell
cd react-js-playground
npm test -- src/editor/EditorGrid.test.jsx src/App.styles.test.js
```

Expected: FAIL: компонент игнорирует `workspaceMode` и продолжает рендерить три панели.

- [ ] **Step 3: Реализовать условный рендер без дублирования редактора**

В `EditorGrid.jsx` импортировать `WORKSPACE_MODE_JAVASCRIPT`, вычислить:

```js
const javascriptOnly = workspaceMode === WORKSPACE_MODE_JAVASCRIPT
const visibleLanguages = javascriptOnly
  ? [WORKSPACE_MODE_JAVASCRIPT]
  : editorLanguages
```

Вынести существующий JSX панели в локальную функцию `renderEditor(language)`. Для секции использовать:

```jsx
function renderEditor(language) {
  const editorDiagnostics = diagnostics.filter(
    (item) => item.source === language,
  )
  const errorCount = editorDiagnostics.filter(
    (item) => item.severity === 'error',
  ).length
  const editorReveal = reveal?.source === language ? reveal : null

  return (
    <section
      key={language}
      className={`editor-grid__panel${
        activeEditor === language ? ' editor-grid__panel--active' : ''
      }`}
      data-language={language}
      id={`editor-panel-${language}`}
      role={javascriptOnly ? 'region' : 'tabpanel'}
      aria-label={javascriptOnly ? labels[language] : undefined}
      aria-labelledby={javascriptOnly ? undefined : `editor-tab-${language}`}
    >
      <header>
        <h2>{labels[language]}</h2>
        <span aria-label={labels.errors[language]}>{errorCount}</span>
        <button type="button" onClick={() => onFormat(language)}>
          {labels.format}
        </button>
      </header>
      <CodeEditor
        language={language}
        interfaceLanguage={project.language}
        value={project[language]}
        onChange={(value) => onCodeChange(language, value)}
        diagnostics={editorDiagnostics}
        reveal={editorReveal}
        onDiagnosticsChange={(source, items) => {
          if (source === language) onDiagnosticsChange(source, items)
        }}
        onFormat={onFormat}
        onRun={onRun}
        onBlur={onEditorBlur}
      />
    </section>
  )
}
```

Рендерить tablist только при `!javascriptOnly`. Для панелей использовать две ветки:

```jsx
{javascriptOnly ? (
  <div className="editor-grid__panels editor-grid__panels--single">
    {visibleLanguages.map(renderEditor)}
  </div>
) : (
  <ResizablePanelGroup
    className="editor-grid__panels"
    widths={widthsForDisplay(editorWidths)}
    minimumWidths={EDITOR_MIN_WIDTHS}
    defaultWidths={widthsForDisplay(DEFAULT_EDITOR_WIDTHS)}
    labels={labels.resizeEditors}
    onChange={(displayWidths) => {
      onEditorWidthsChange(widthsForStorage(displayWidths))
    }}
  >
    {visibleLanguages.map(renderEditor)}
  </ResizablePanelGroup>
)}
```

Корневой класс:

```jsx
className={`editor-grid${javascriptOnly ? ' editor-grid--javascript' : ''}`}
```

В `App.css` добавить:

```css
.editor-grid.editor-grid--javascript {
  grid-template-rows: minmax(0, 1fr);
  row-gap: 0;
}

.editor-grid--javascript .editor-grid__panels--single {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  min-height: 0;
}
```

- [ ] **Step 4: Проверить обе компоновки и CSS**

Run:

```powershell
cd react-js-playground
npm test -- src/editor/EditorGrid.test.jsx src/App.styles.test.js
npm run lint -- src/editor/EditorGrid.jsx src/editor/EditorGrid.test.jsx src/App.styles.test.js
```

Expected: PASS; существующие web-mode тесты по-прежнему видят три панели и два разделителя.

- [ ] **Step 5: Зафиксировать EditorGrid**

```powershell
git add react-js-playground/src/editor/EditorGrid.jsx react-js-playground/src/editor/EditorGrid.test.jsx react-js-playground/src/App.css react-js-playground/src/App.styles.test.js
git commit -m "feat: развернуть JavaScript-редактор на всю ширину"
```

---

### Task 4: Интеграция режима, скрытый runner и полноширинный Output

**Files:**
- Modify: `react-js-playground/src/App.jsx`
- Modify: `react-js-playground/src/App.test.jsx`
- Modify: `react-js-playground/src/App.css`
- Modify: `react-js-playground/src/App.styles.test.js`

**Interfaces:**
- Consumes: константы workspace mode, `Toolbar.onWorkspaceModeChange`, `EditorGrid.workspaceMode`.
- Produces: сохраняемое переключение, mode-aware formatting/reset и CSS-класс `app-output--javascript`.

- [ ] **Step 1: Написать падающие интеграционные тесты переключения**

Добавить в `App.test.jsx`:

```jsx
it('switches to JavaScript-only mode and restores the web workspace', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  seedProject({
    html: '<main>Saved HTML</main>',
    css: 'main { color: red; }',
    javascript: 'console.log("algorithm")',
    editorWidths: [20, 30, 50],
    previewWidth: 61,
  })
  const view = render(<App />)

  await user.click(screen.getByRole('button', { name: 'JS only' }))

  expect(screen.getByLabelText('JAVASCRIPT code editor')).toBeInTheDocument()
  expect(screen.queryByLabelText('HTML code editor')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('CSS code editor')).not.toBeInTheDocument()
  expect(screen.getByTitle('Preview')).not.toBeVisible()
  expect(view.container.querySelector('.app-output'))
    .toHaveClass('app-output--javascript')
  expect(screen.getByRole('separator', { name: 'Resize editors' }))
    .toBeVisible()
  expect(screen.getByRole('tabpanel', { name: 'Console' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'HTML + CSS + JS' }))

  expect(editorView('html').state.doc.toString()).toBe('<main>Saved HTML</main>')
  expect(editorView('css').state.doc.toString()).toBe('main { color: red; }')
  expect(editorView('javascript').state.doc.toString())
    .toBe('console.log("algorithm")')
  act(() => vi.advanceTimersByTime(300))
  const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY))
  expect(saved.editorWidths).toEqual([20, 30, 50])
  expect(saved.previewWidth).toBe(61)
})
```

Добавить отдельный тест сохранения после перезагрузки:

```jsx
it('restores JavaScript-only mode from local storage', () => {
  seedProject({ workspaceMode: 'javascript', activeEditor: 'javascript' })
  render(<App />)

  expect(screen.getByRole('button', { name: 'HTML + CSS + JS' }))
    .toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByLabelText('JAVASCRIPT code editor')).toBeInTheDocument()
  expect(screen.queryByLabelText('HTML code editor')).not.toBeInTheDocument()
})
```

- [ ] **Step 2: Написать падающие тесты formatting, reset и hidden runner**

```jsx
it('formats only JavaScript through Format all in JavaScript mode', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const formatSource = vi.spyOn(FormatSourceModule, 'formatSource')
  seedProject({
    workspaceMode: 'javascript',
    activeEditor: 'javascript',
    html: '<main><span>keep</span></main>',
    css: 'main{color:red}',
    javascript: 'const value={answer:42}',
  })
  render(<App />)

  await user.click(screen.getByRole('button', { name: 'Format all' }))
  await waitFor(() => expect(formatSource).toHaveBeenCalledTimes(1))

  expect(formatSource).toHaveBeenCalledWith(
    'javascript',
    'const value={answer:42}',
  )
})

it('keeps the selected workspace mode after reset', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  seedProject({ workspaceMode: 'javascript', activeEditor: 'javascript' })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<App />)

  await user.click(screen.getByRole('button', { name: 'Reset' }))

  expect(screen.getByRole('button', { name: 'HTML + CSS + JS' }))
    .toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByLabelText('JAVASCRIPT code editor')).toBeInTheDocument()
})

it('receives console events while the preview is hidden', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  seedProject({
    workspaceMode: 'javascript',
    activeEditor: 'javascript',
    javascript: 'console.log("visible output")',
  })
  render(<App />)

  const frame = screen.getByTitle('Preview')
  expect(frame).not.toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Run' }))
  const acceptedRun = acceptRun(frame)
  emitRunEvent(frame, acceptedRun, {
    type: 'console',
    level: 'log',
    args: ['visible output'],
  })

  expect(screen.getByText('visible output')).toBeInTheDocument()
})
```

- [ ] **Step 3: Подтвердить ожидаемое падение интеграционных тестов**

Run:

```powershell
cd react-js-playground
npm test -- src/App.test.jsx src/App.styles.test.js
```

Expected: FAIL: `App` ещё не передаёт mode props, форматирует три языка и не применяет JS layout.

- [ ] **Step 4: Реализовать orchestration в App**

Импортировать константы режимов и вычислить перед `return`:

```js
const javascriptOnly = project.workspaceMode === WORKSPACE_MODE_JAVASCRIPT
const visibleDiagnostics = javascriptOnly
  ? allDiagnostics.filter(({ source }) => source === 'javascript')
  : allDiagnostics
```

Добавить callback:

```js
const handleWorkspaceModeChange = useCallback((workspaceMode) => {
  updateProject((current) => ({
    ...current,
    workspaceMode,
    activeEditor: workspaceMode === WORKSPACE_MODE_JAVASCRIPT
      ? 'javascript'
      : current.activeEditor,
  }))
  setReveal(null)
}, [updateProject])
```

Передать в `Toolbar`:

```jsx
workspaceMode={project.workspaceMode}
onWorkspaceModeChange={handleWorkspaceModeChange}
```

Изменить форматирование:

```jsx
onFormatAll={() => {
  void formatLanguages(
    javascriptOnly ? ['javascript'] : editorLanguages,
  )
}}
```

Изменить reset, сохранив текущий режим:

```js
const handleReset = useCallback(() => {
  const { language, workspaceMode } = projectRef.current
  if (!window.confirm(t(language, 'confirm.reset'))) return
  formatGenerationRef.current += 1
  const resetProject = createDefaultProject(language)
  updateProject({
    ...resetProject,
    workspaceMode,
    activeEditor: workspaceMode === WORKSPACE_MODE_JAVASCRIPT
      ? 'javascript'
      : resetProject.activeEditor,
  })
  setNotice(null)
  setReveal(null)
}, [updateProject])
```

Передать `workspaceMode={project.workspaceMode}` в `EditorGrid`. Для `OutputPanel` использовать `visibleDiagnostics`, а все диагностики продолжать передавать в `EditorGrid`, чтобы они не удалялись из state.

Добавить класс нижней области, не меняя детей и не размонтируя PreviewPane:

```jsx
<ResizablePanelGroup
  className={`app-output${
    javascriptOnly ? ' app-output--javascript' : ''
  }`}
  widths={[project.previewWidth, 100 - project.previewWidth]}
  minimumWidths={OUTPUT_MIN_WIDTHS}
  defaultWidths={[
    DEFAULT_PREVIEW_WIDTH,
    100 - DEFAULT_PREVIEW_WIDTH,
  ]}
  labels={[t(project.language, 'layout.resizePreviewOutput')]}
  onChange={([previewWidth]) => {
    updateProject((current) => ({ ...current, previewWidth }))
  }}
>
```

- [ ] **Step 5: Добавить desktop/mobile CSS полноширинного Output**

В `App.css` после `.app-output` добавить:

```css
.app-output.app-output--javascript {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  row-gap: 0;
}

.app-output--javascript > .preview-pane,
.app-output--javascript > .vertical-resize-handle {
  display: none;
}
```

Специфичность `.app-output.app-output--javascript` должна переопределить мобильные `grid-template-columns`, `grid-template-rows` и `row-gap` без `!important`.

Добавить в `App.styles.test.js`:

```js
it('expands output and hides preview controls in JavaScript mode', () => {
  expect(appCss).toMatch(
    /\.app-output\.app-output--javascript\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)[^}]*row-gap:\s*0/,
  )
  expect(appCss).toMatch(
    /\.app-output--javascript > \.preview-pane,\s*\.app-output--javascript > \.vertical-resize-handle\s*\{[^}]*display:\s*none/,
  )
})
```

- [ ] **Step 6: Проверить интеграцию и отсутствие регрессий**

Run:

```powershell
cd react-js-playground
npm test -- src/App.test.jsx src/App.styles.test.js src/editor/EditorGrid.test.jsx src/components/Toolbar.test.jsx src/project/projectStorage.test.js
npm run lint
```

Expected: PASS; режим работает, hidden runner отдаёт события, web layout сохраняет старые тесты.

- [ ] **Step 7: Зафиксировать интеграцию**

```powershell
git add react-js-playground/src/App.jsx react-js-playground/src/App.test.jsx react-js-playground/src/App.css react-js-playground/src/App.styles.test.js
git commit -m "feat: добавить режим только JavaScript"
```

---

### Task 5: Документация и полный verification gate

**Files:**
- Modify: `react-js-playground/README.md`

**Interfaces:**
- Produces: пользовательскую инструкцию и подтверждённую production-сборку.

- [ ] **Step 1: Обновить README**

После списка возможностей редакторов добавить:

```markdown
## Режим «Только JavaScript»

Кнопка «Только JS» в верхней панели скрывает HTML, CSS и визуальный
предпросмотр. JavaScript-редактор и панель «Консоль / Ошибки / Результат»
занимают всю ширину — это удобно для алгоритмов и задач на методы массивов.

Кнопка «HTML + CSS + JS» возвращает стандартный интерфейс. Переключение не
удаляет код и не сбрасывает размеры панелей. Выбранный режим сохраняется после
перезагрузки страницы.
```

- [ ] **Step 2: Запустить полный автоматический gate**

Run:

```powershell
cd react-js-playground
npm test
npm run lint
npm run build -- --base=/PlayGround/
cd ..
git diff --check
git status --short
```

Expected:

- все тестовые файлы и не менее 263 существующих тестов плюс новые проходят;
- ESLint завершается с кодом 0;
- Vite создаёт `dist/index.html` и assets;
- предупреждение Node 20.18.0 допустимо, но build должен завершиться успешно;
- `git diff --check` не выводит ошибок;
- в `git status --short` изменён только README до его коммита.

- [ ] **Step 3: Зафиксировать документацию**

```powershell
git add react-js-playground/README.md
git commit -m "docs: описать режим только JavaScript"
```

- [ ] **Step 4: Проверить режим в локальном браузере**

Run:

```powershell
cd react-js-playground
npm run dev -- --host 127.0.0.1
```

В Browser открыть `http://127.0.0.1:5173/` и проверить:

1. В standard mode видны HTML, JavaScript, CSS, Preview и Output.
2. «Только JS» оставляет один полноширинный JS-редактор и полноширинный Output.
3. Preview и вертикальные разделители отсутствуют визуально и в accessibility snapshot.
4. `console.log([1, 2, 3].map((value) => value * 2))` выводит `[2,4,6]`.
5. Вкладки Errors и Result продолжают переключаться.
6. После перезагрузки остаётся JavaScript mode.
7. «HTML + CSS + JS» возвращает сохранённые HTML/CSS и прежние размеры.
8. При viewport меньше 900 px видны только JS и Output без пустой второй строки.

Expected: все восемь проверок проходят без console errors приложения.

---

### Task 6: Публикация GitHub Pages

**Files:**
- Verify: `.github/workflows/pages.yml`
- Verify: public deployment at `https://andreyzayzew01.github.io/PlayGround/`

**Interfaces:**
- Consumes: проверенный `main` и существующий push-triggered Pages workflow.
- Produces: опубликованную версию режима «Только JavaScript».

- [ ] **Step 1: Проверить историю и отсутствие расхождения с origin**

Run:

```powershell
git fetch origin
git status --short
git merge-base --is-ancestor origin/main main
git log --oneline origin/main..main
```

Expected: рабочее дерево чистое; ancestor-проверка возвращает exit 0; список содержит новые локальные commits. Если `origin/main` не является предком `main`, остановиться и согласовать интеграцию, не выполнять force-push.

- [ ] **Step 2: Отправить проверенный main**

```powershell
git push origin main
```

Expected: push завершается fast-forward и запускает `.github/workflows/pages.yml`.

- [ ] **Step 3: Дождаться GitHub Actions через браузер**

Открыть:

```text
https://github.com/AndreyZayzew01/PlayGround/actions/workflows/pages.yml
```

Найти запуск для отправленного commit SHA и дождаться статуса Success. При Failure открыть failing step, сохранить точный лог и исправлять только подтверждённую причину; после исправления повторить полный gate и push.

- [ ] **Step 4: Проверить опубликованный сайт**

Получить cache-busting URL:

```powershell
$deploymentSha = git rev-parse --short HEAD
$deploymentUrl = "https://andreyzayzew01.github.io/PlayGround/?version=$deploymentSha"
$deploymentUrl
```

Открыть выведенный `$deploymentUrl` в Browser. Проверить переключение `Только JS` → `HTML + CSS + JS`, запуск `console.log(123)`, сохранение режима после reload и восстановление всех редакторов.

Expected: публичный сайт соответствует локальной проверке, GitHub Pages отдаёт HTTP 200.

- [ ] **Step 5: Зафиксировать итоговый статус**

Run:

```powershell
git status --short
git rev-parse --short HEAD
git rev-parse --short origin/main
```

Expected: рабочее дерево чистое; локальный HEAD и `origin/main` совпадают.
