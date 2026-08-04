# JavaScript Editor Assistance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить типозависимые подсказки свойств JavaScript, автоформатирование покинутого редактора и привычные отступы по `Tab`.

**Architecture:** Статический каталог JavaScript API и чистый источник CodeMirror определяют очевидный тип выражения без исполнения пользовательского кода. Событие потери фокуса проходит из `CodeEditor` через `EditorGrid` в `App`, где существующий асинхронный форматтер получает тихий автоматический режим и защиту от устаревших результатов. Настройка `autoFormat` хранится в проекте и отображается рядом с `autoRun`.

**Tech Stack:** React 19, CodeMirror 6, Prettier 3, Vitest 4, Testing Library.

## Global Constraints

- Не подключать TypeScript Language Service и новые runtime-зависимости.
- Не исполнять пользовательский код для получения подсказок.
- `autoFormat` по умолчанию равен `false` и форматирует только редактор, потерявший фокус.
- Ошибка автоматического форматирования не меняет код и не показывает уведомление; ручная ошибка сохраняет текущее уведомление.
- `Tab` создаёт отступ в 2 пробела, `Shift + Tab` уменьшает его, `Esc`, затем `Tab` позволяет покинуть редактор.
- Асинхронное форматирование не должно перезаписывать более свежие изменения.

---

### Task 1: JavaScript member completion source

**Files:**
- Create: `react-js-playground/src/editor/javascriptCompletions.js`
- Create: `react-js-playground/src/editor/javascriptCompletions.test.js`
- Modify: `react-js-playground/src/editor/editorExtensions.js`

**Interfaces:**
- Produces: `javascriptMemberCompletionSource(context): CompletionResult | null` для CodeMirror.
- Consumes: `CompletionContext.state.doc`, `CompletionContext.pos` и штатный `javascript()` language support.

- [ ] **Step 1: Write failing unit tests for typed and fallback members**

Создать состояния через `EditorState.create`, установить курсор в конец документа и вызвать `javascriptMemberCompletionSource(new CompletionContext(state, state.doc.length, true))`. Проверить:

```js
it.each([
  ['const array = [1, 2]\narray.leng', 'length'],
  ["const text = 'hello'\ntext.toUpper", 'toUpperCase'],
  ['const values = new Set()\nvalues.has', 'has'],
  ['Math.flo', 'floor'],
  ['unknown.leng', 'length'],
])('suggests %s member', (source, expected) => {
  const result = complete(source)
  expect(result.options.map(({ label }) => label)).toContain(expected)
  expect(source.slice(result.from)).toBe(source.split('.').at(-1))
})
```

Также проверить, что источник возвращает `null` для `const array = []` без обращения к свойству.

- [ ] **Step 2: Run the focused test and verify failure**

Run: `npm test -- src/editor/javascriptCompletions.test.js`

Expected: FAIL, потому что модуль `javascriptCompletions.js` ещё не существует.

- [ ] **Step 3: Implement the static catalog and conservative type inference**

Создать неизменяемые списки `array`, `string`, `object`, `map`, `set`, `date`, `promise`, `math`, `json`, `console`, `document`, `window`. Каждая запись имеет форму:

```js
{ label: 'length', type: 'property', detail: 'Array property' }
{ label: 'map', type: 'method', detail: 'Array method' }
```

Реализовать следующие чистые функции внутри модуля:

```js
function memberAccessAt(source, pos) {
  const match = source.slice(0, pos).match(/([A-Za-z_$][\w$]*)\.([\w$]*)$/)
  return match ? {
    objectName: match[1],
    propertyFrom: pos - match[2].length,
  } : null
}

function inferDeclaredType(sourceBeforeCursor, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const declaration = new RegExp(
    `(?:const|let|var)\\s+${escaped}\\s*=\\s*([^;\\n]+)`,
    'g',
  )
  const matches = [...sourceBeforeCursor.matchAll(declaration)]
  const initializer = matches.at(-1)?.[1]?.trim() ?? ''
  if (/^\[/.test(initializer) || /^new\s+Array\b/.test(initializer)) return 'array'
  if (/^['"`]/.test(initializer) || /^new\s+String\b/.test(initializer)) return 'string'
  if (/^\{/.test(initializer) || /^new\s+Object\b/.test(initializer)) return 'object'
  for (const type of ['Map', 'Set', 'Date', 'Promise']) {
    if (new RegExp(`^new\\s+${type}\\b`).test(initializer)) return type.toLowerCase()
  }
  return null
}
```

`javascriptMemberCompletionSource` выбирает каталог глобального имени, затем объявленный тип, затем общий каталог. Результат:

```js
return {
  from: access.propertyFrom,
  options: memberCatalog[type] ?? commonMembers,
  validFor: /^\w*$/,
}
```

- [ ] **Step 4: Integrate the source without replacing built-in completions**

В `editorExtensions.js` добавить отдельное расширение только для JavaScript:

```js
const completionExtensions = {
  html: [],
  css: [],
  javascript: javascriptLanguage.data.of({
    autocomplete: javascriptMemberCompletionSource,
  }),
}
```

Импортировать `javascriptLanguage` и добавить `completionExtensions[language]` после `languageExtensions[language]`. Не использовать `autocompletion({ override: [...] })`, чтобы штатные сниппеты и локальные имена остались доступны.

- [ ] **Step 5: Run focused editor tests**

Run: `npm test -- src/editor/javascriptCompletions.test.js src/editor/editorExtensions.test.js`

Expected: PASS.

- [ ] **Step 6: Commit autocomplete**

```bash
git add react-js-playground/src/editor/javascriptCompletions.js react-js-playground/src/editor/javascriptCompletions.test.js react-js-playground/src/editor/editorExtensions.js
git commit -m "feat: добавить подсказки свойств JavaScript"
```

---

### Task 2: Editor Tab behavior and blur event

**Files:**
- Modify: `react-js-playground/src/editor/editorExtensions.js`
- Modify: `react-js-playground/src/editor/CodeEditor.jsx`
- Modify: `react-js-playground/src/editor/CodeEditor.test.jsx`
- Modify: `react-js-playground/src/editor/EditorGrid.jsx`
- Modify: `react-js-playground/src/editor/EditorGrid.test.jsx`

**Interfaces:**
- Produces: `CodeEditor` prop `onBlur(language)` and `EditorGrid` prop `onEditorBlur(language)`.
- Consumes: `indentWithTab` from `@codemirror/commands` and the existing mutable `callbacksRef`.

- [ ] **Step 1: Write failing CodeEditor tests for Tab and blur**

Добавить `onBlur: vi.fn()` в базовые props. Для `Tab` установить курсор перед строкой и отправить клавиатурное событие в `.cm-content`:

```js
const editor = screen.getByLabelText('JAVASCRIPT code editor')
const view = EditorView.findFromDOM(editor)
act(() => view.dispatch({ selection: { anchor: 0 } }))
fireEvent.keyDown(editor, { key: 'Tab', code: 'Tab' })
expect(view.state.doc.toString()).toBe('  const value = 1')
```

Затем отправить `Shift + Tab` и ожидать исходный текст. Отдельный тест фокусирует редактор, отправляет `Escape`, затем `Tab`, и проверяет, что второе событие не предотвращено. Тест blur:

```js
fireEvent.blur(screen.getByLabelText('JAVASCRIPT code editor'))
expect(onBlur).toHaveBeenCalledWith('javascript')
```

- [ ] **Step 2: Run the focused CodeEditor test and verify failure**

Run: `npm test -- src/editor/CodeEditor.test.jsx`

Expected: FAIL для отступа и отсутствующего callback потери фокуса.

- [ ] **Step 3: Add CodeMirror indentation and DOM blur handler**

В `editorExtensions.js` импортировать `indentWithTab` и добавить его первым в `Prec.highest(keymap.of([...]))`:

```js
Prec.highest(keymap.of([
  indentWithTab,
  // существующие Mod-Shift-f и Mod-Enter
]))
```

Добавить в массив расширений:

```js
EditorState.tabSize.of(2),
EditorView.domEventHandlers({
  blur: () => {
    callbacksRef.current.onBlur(language)
  },
}),
```

`CodeEditor` принимает `onBlur`, хранит его в `callbacksRef` и dependency list. Штатное поведение CodeMirror `Escape` переключает режим Tab focus, поэтому отдельный глобальный listener не добавляется.

- [ ] **Step 4: Propagate blur through EditorGrid**

Добавить prop `onEditorBlur` и передать его редакторам:

```jsx
<CodeEditor
  // существующие props
  onBlur={onEditorBlur}
/>
```

В тесте `EditorGrid` передать spy, вызвать blur JavaScript-редактора и проверить вызов с `'javascript'`.

- [ ] **Step 5: Run focused editor tests**

Run: `npm test -- src/editor/CodeEditor.test.jsx src/editor/EditorGrid.test.jsx`

Expected: PASS.

- [ ] **Step 6: Commit keyboard and blur plumbing**

```bash
git add react-js-playground/src/editor/editorExtensions.js react-js-playground/src/editor/CodeEditor.jsx react-js-playground/src/editor/CodeEditor.test.jsx react-js-playground/src/editor/EditorGrid.jsx react-js-playground/src/editor/EditorGrid.test.jsx
git commit -m "feat: использовать Tab для отступов в редакторе"
```

---

### Task 3: Persisted auto-format control and localization

**Files:**
- Modify: `react-js-playground/src/project/defaultProject.js`
- Modify: `react-js-playground/src/project/projectStorage.js`
- Modify: `react-js-playground/src/project/projectStorage.test.js`
- Modify: `react-js-playground/src/i18n/i18n.js`
- Modify: `react-js-playground/src/i18n/i18n.test.js`
- Modify: `react-js-playground/src/components/Toolbar.jsx`
- Modify: `react-js-playground/src/components/Toolbar.test.jsx`

**Interfaces:**
- Produces: project field `autoFormat: boolean`; Toolbar props `autoFormat` and `onAutoFormatChange(boolean)`.
- Consumes: existing v1 localStorage schema and `t(language, key)`.

- [ ] **Step 1: Write failing persistence and localization tests**

Проверить `createDefaultProject('en').autoFormat === false`. Сохранённый проект без поля должен загрузиться как валидный и получить `autoFormat: false`; проект с `autoFormat: true` должен сохранить `true`.

В i18n-тесте проверить:

```js
expect(t('ru', 'toolbar.autoFormat')).toBe('Автоформатирование')
expect(t('en', 'toolbar.autoFormat')).toBe('Auto-format')
```

- [ ] **Step 2: Run storage and i18n tests and verify failure**

Run: `npm test -- src/project/projectStorage.test.js src/i18n/i18n.test.js`

Expected: FAIL из-за отсутствия `autoFormat` и переводов.

- [ ] **Step 3: Add backward-compatible project field**

В default project добавить:

```js
autoRun: true,
autoFormat: false,
```

Версию и ключ хранилища не менять. В `loadProject` нормализовать значение:

```js
project: {
  ...saved,
  autoFormat: saved.autoFormat === true,
  // существующая нормализация layout
}
```

Не добавлять `autoFormat` в обязательную часть `isProject`, чтобы старые v1-сохранения не удалялись.

- [ ] **Step 4: Write failing Toolbar routing test**

Расширить текущий тест Toolbar:

```jsx
<Toolbar
  autoFormat={false}
  onAutoFormatChange={onAutoFormatChange}
  // существующие props
/>
```

Нажать checkbox с именем `t('ru', 'toolbar.autoFormat')` и ожидать `onAutoFormatChange(true)`.

- [ ] **Step 5: Implement the localized checkbox beside Auto-run**

Добавить `toolbar.autoFormat` в обе словарные секции. В `Toolbar.jsx` поместить сразу после auto-run:

```jsx
<label>
  <input
    type="checkbox"
    checked={autoFormat}
    onChange={(event) => onAutoFormatChange(event.target.checked)}
  />
  {t(language, 'toolbar.autoFormat')}
</label>
```

- [ ] **Step 6: Run focused state and toolbar tests**

Run: `npm test -- src/project/projectStorage.test.js src/i18n/i18n.test.js src/components/Toolbar.test.jsx`

Expected: PASS.

- [ ] **Step 7: Commit auto-format setting**

```bash
git add react-js-playground/src/project/defaultProject.js react-js-playground/src/project/projectStorage.js react-js-playground/src/project/projectStorage.test.js react-js-playground/src/i18n/i18n.js react-js-playground/src/i18n/i18n.test.js react-js-playground/src/components/Toolbar.jsx react-js-playground/src/components/Toolbar.test.jsx
git commit -m "feat: добавить настройку автоформатирования"
```

---

### Task 4: Auto-format on editor blur

**Files:**
- Modify: `react-js-playground/src/App.jsx`
- Modify: `react-js-playground/src/App.test.jsx`
- Modify: `react-js-playground/README.md`

**Interfaces:**
- Consumes: `EditorGrid.onEditorBlur(language)`, `project.autoFormat`, `formatSource(language, source)`.
- Produces: `formatLanguages(languages, { silent = false })` and `handleEditorBlur(language)` behavior.

- [ ] **Step 1: Write failing App integration tests**

Добавить тест, который загружает `autoFormat: true`, заменяет JavaScript на `const x={a:1}`, фокусирует JavaScript-редактор и переводит фокус на кнопку Run. Ожидать:

```js
await waitFor(() => {
  expect(editorView('javascript').state.doc.toString())
    .toBe('const x = { a: 1 }\n')
})
expect(editorView('html').state.doc.toString()).toBe(originalHtml)
```

Второй тест использует `autoFormat: false` и ожидает неизменный JavaScript. Третий использует `autoFormat: true` и `const =`, переводит фокус наружу, ожидает исходный текст и отсутствие `notice.formatFailed`.

Четвёртый тест мокает отложенный `formatSource`, инициирует blur, затем меняет код до завершения Promise и проверяет, что форматированный старый текст не применён.

- [ ] **Step 2: Run the focused App tests and verify failure**

Run: `npm test -- src/App.test.jsx`

Expected: FAIL, потому что Toolbar ещё не связан с проектом, а EditorGrid не получает blur handler.

- [ ] **Step 3: Connect Toolbar and silent formatting mode**

Передать в Toolbar:

```jsx
autoFormat={project.autoFormat}
onAutoFormatChange={(autoFormat) => {
  updateProject((current) => ({ ...current, autoFormat }))
}}
```

Изменить formatter API:

```js
const formatLanguages = useCallback(async (languages, { silent = false } = {}) => {
  // существующие generation и snapshot
  try {
    // существующее форматирование и проверка snapshot
    if (!silent) setNotice(null)
  } catch {
    if (generation !== formatGenerationRef.current) return
    if (!silent) setNotice('notice.formatFailed')
  }
}, [updateProject])
```

Автоматический handler использует актуальный ref:

```js
const handleEditorBlur = useCallback((language) => {
  if (!projectRef.current.autoFormat) return
  void formatLanguages([language], { silent: true })
}, [formatLanguages])
```

Передать `onEditorBlur={handleEditorBlur}` в `EditorGrid`. Ручные кнопки продолжают вызывать `formatLanguages` без `silent`.

- [ ] **Step 4: Update README behavior list**

В разделе возможностей описать подсказки стандартных свойств, автоформатирование при уходе из редактора и `Tab`/`Shift + Tab`; удалить утверждение, что auto-format отсутствует.

- [ ] **Step 5: Run focused integration tests**

Run: `npm test -- src/App.test.jsx`

Expected: PASS.

- [ ] **Step 6: Commit blur formatting integration**

```bash
git add react-js-playground/src/App.jsx react-js-playground/src/App.test.jsx react-js-playground/README.md
git commit -m "feat: форматировать редактор при потере фокуса"
```

---

### Task 5: Full regression and browser verification

**Files:**
- Modify only files implicated by a failing verification.

**Interfaces:**
- Consumes: completed Tasks 1–4.
- Produces: verified production-ready feature set.

- [ ] **Step 1: Run complete automated checks**

Run from `react-js-playground`:

```bash
npm test
npm run lint
npm run build
```

Expected: all tests PASS, ESLint exits 0, Vite build exits 0. Record the existing Node engine and chunk-size warnings separately if they remain non-fatal.

- [ ] **Step 2: Start or reuse the local development server**

Run: `npm run dev -- --host 127.0.0.1`

Expected: Vite reports a URL such as `http://127.0.0.1:5173/`.

- [ ] **Step 3: Verify in the browser**

Проверить последовательно:

1. В JavaScript ввести `const array = [1, 2]`, затем `array.leng`; список содержит `length`, выбор дополняет выражение.
2. Ввести `array.`; список содержит `map`, `filter`, `find`, `reduce` и `length`.
3. Нажать `Tab` внутри строки; появляется отступ из 2 пробелов. `Shift + Tab` его удаляет.
4. Нажать `Esc`, затем `Tab`; фокус покидает редактор.
5. Включить «Автоформатирование», ввести `const x={a:1}` и перейти в другой элемент; код становится `const x = { a: 1 }`.
6. Оставить синтаксически ошибочный код и выйти; код сохраняется, уведомление не появляется.
7. Перезагрузить страницу; галочка сохраняет состояние.

- [ ] **Step 4: Review final diff and repository state**

Run:

```bash
git diff --check
git status --short
git log -6 --oneline
```

Expected: `git diff --check` без вывода; рабочее дерево чистое после коммитов; четыре feature-коммита и два documentation-коммита видны в истории.
