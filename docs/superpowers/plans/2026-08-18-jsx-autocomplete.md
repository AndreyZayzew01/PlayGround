# JSX Autocomplete Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить в React-редактор контекстные JSX-подсказки с компактным списком, серым inline-продолжением и умной вставкой.

**Architecture:** Независимый каталог описывает стандартные теги, атрибуты и значения. Чистый анализатор определяет JSX-контекст возле курсора, completion source преобразует его в варианты CodeMirror, а отдельный ViewPlugin показывает inline-текст выбранного варианта. Интеграция остаётся внутри текущего `editorExtensions` и не затрагивает компилятор React.

**Tech Stack:** React 19, CodeMirror 6, `@codemirror/autocomplete`, `@codemirror/lang-javascript`, Vitest, Testing Library.

## Global Constraints

- Работать только в React/JSX-редакторе; JavaScript, HTML и CSS режимы не менять.
- Автоматический вызов и `Ctrl+Space` должны использовать один источник вариантов.
- `Tab` принимает inline-подсказку только при активном completion; иначе создаёт обычный отступ.
- Не добавлять Language Server, TypeScript, сетевые запросы или новые зависимости.
- Не реализовывать пропсы пользовательских компонентов и автоматические импорты.

---

### Task 1: Каталог и анализ JSX-контекста

**Files:**
- Create: `react-js-playground/src/editor/jsxCatalog.js`
- Create: `react-js-playground/src/editor/jsxCompletionContext.js`
- Create: `react-js-playground/src/editor/jsxCompletionContext.test.js`

**Interfaces:**
- Produces: `JSX_TAGS`, `JSX_GLOBAL_ATTRIBUTES`, `JSX_TAG_ATTRIBUTES`, `JSX_ATTRIBUTE_VALUES`, `JSX_VOID_TAGS`.
- Produces: `analyzeJsxCompletionContext(state, pos) -> { kind, from, to, prefix, tagName, attributeName, existingAttributes } | null`.

- [ ] **Step 1: Write failing context tests**

```js
it.each([
  ['<inp', 'tag', 'inp'],
  ['<input pla', 'attribute', 'pla'],
  ['<input type="em', 'value', 'em'],
])('detects %s', (source, kind, prefix) => {
  const state = EditorState.create({
    doc: `export default () => (${source})`,
    extensions: [javascript({ jsx: true })],
  })
  expect(analyzeJsxCompletionContext(state, state.doc.toString().indexOf(source) + source.length))
    .toMatchObject({ kind, prefix })
})

it.each([
  'const value = "<inp"',
  'export default () => <>plain text</>',
  'export default () => </di',
])('returns null outside an opening JSX tag for %s', (source) => {
  const state = EditorState.create({ doc: source, extensions: [javascript({ jsx: true })] })
  expect(analyzeJsxCompletionContext(state, state.doc.length)).toBeNull()
})
```

- [ ] **Step 2: Run the context tests and verify RED**

Run: `npm test -- src/editor/jsxCompletionContext.test.js`

Expected: FAIL because both new modules are missing.

- [ ] **Step 3: Add the immutable v1 catalog**

```js
export const JSX_TAGS = Object.freeze([
  'a', 'article', 'aside', 'button', 'div', 'fieldset', 'footer', 'form',
  'h1', 'h2', 'h3', 'header', 'img', 'input', 'label', 'li', 'main', 'nav',
  'ol', 'option', 'p', 'section', 'select', 'span', 'textarea', 'ul',
])

export const JSX_VOID_TAGS = new Set(['img', 'input'])

export const JSX_GLOBAL_ATTRIBUTES = Object.freeze([
  'className', 'id', 'style', 'title', 'role', 'tabIndex', 'hidden',
  'aria-label', 'onClick', 'onChange', 'onInput', 'onSubmit', 'onFocus',
  'onBlur', 'onKeyDown', 'onKeyUp',
])

export const JSX_TAG_ATTRIBUTES = Object.freeze({
  a: ['href', 'target', 'rel', 'download'],
  button: ['type', 'disabled', 'name', 'value'],
  form: ['action', 'method', 'noValidate', 'autoComplete'],
  img: ['src', 'alt', 'width', 'height', 'loading'],
  input: ['type', 'value', 'defaultValue', 'placeholder', 'name', 'checked',
    'defaultChecked', 'disabled', 'required', 'min', 'max', 'step', 'autoComplete'],
  label: ['htmlFor'],
  option: ['value', 'disabled'],
  select: ['value', 'defaultValue', 'multiple', 'disabled', 'required', 'name'],
  textarea: ['value', 'defaultValue', 'placeholder', 'rows', 'cols', 'maxLength'],
})

export const JSX_ATTRIBUTE_VALUES = Object.freeze({
  'input:type': ['text', 'email', 'number', 'password', 'checkbox', 'radio',
    'date', 'file', 'search', 'tel', 'url'],
  'button:type': ['button', 'submit', 'reset'],
  'form:method': ['get', 'post'],
  'a:target': ['_self', '_blank', '_parent', '_top'],
  'img:loading': ['eager', 'lazy'],
  autoComplete: ['on', 'off'],
})
```

- [ ] **Step 4: Implement bounded context analysis**

Implement `analyzeJsxCompletionContext` by resolving the syntax node at `pos`, rejecting JavaScript strings/comments and closing tags, then examining only the substring from the nearest unmatched `<` to `pos`. Return:

```js
{
  kind: 'tag' | 'attribute' | 'value',
  from: number,
  to: number,
  prefix: string,
  tagName: string | null,
  attributeName: string | null,
  existingAttributes: Set<string>,
}
```

For temporarily broken JSX, allow the same bounded text analysis only when the nearest `<` is on the current line and is followed by `/` or an ASCII letter; reject `/` as a closing tag. Value detection must support positions directly after `=` and inside matching single or double quotes.

- [ ] **Step 5: Run tests and commit**

Run: `npm test -- src/editor/jsxCompletionContext.test.js`

Expected: PASS.

```bash
git add react-js-playground/src/editor/jsxCatalog.js react-js-playground/src/editor/jsxCompletionContext.js react-js-playground/src/editor/jsxCompletionContext.test.js
git commit -m "feat: добавить анализ контекста JSX"
```

### Task 2: Completion source и умная вставка

**Files:**
- Create: `react-js-playground/src/editor/jsxCompletions.js`
- Create: `react-js-playground/src/editor/jsxCompletions.test.js`

**Interfaces:**
- Consumes: `analyzeJsxCompletionContext`, catalog exports from Task 1.
- Produces: `jsxCompletionSource(context, language) -> CompletionResult | null`.
- Each JSX completion additionally exposes `inlineText: string` for the inline extension.

- [ ] **Step 1: Write failing completion tests**

Cover these exact outcomes:

```js
expect(labels('<inp')).toEqual(expect.arrayContaining(['input']))
expect(labels('<input pla')).toContain('placeholder')
expect(labels('<input type="em')).toContain('email')
expect(labels('<input type="text" type')).not.toContain('type')
expect(labels('const array = []; array.leng')).not.toContain('input')
```

Create an `EditorView` test for each smart insertion:

```js
expect(applyCompletion('<di', 'div')).toEqual({ doc: '<div></div>', anchor: 5 })
expect(applyCompletion('<inp', 'input')).toEqual({ doc: '<input />', anchor: 7 })
expect(applyCompletion('<div classN', 'className'))
  .toEqual({ doc: '<div className=""', anchor: 16 })
expect(applyCompletion('<input type="em', 'email'))
  .toEqual({ doc: '<input type="email"', anchor: 19 })
```

- [ ] **Step 2: Run tests and verify RED**

Run: `npm test -- src/editor/jsxCompletions.test.js`

Expected: FAIL because `jsxCompletionSource` does not exist.

- [ ] **Step 3: Implement filtering, ranking and localized details**

Build options from the context:

- tag options use `type: 'type'`, detail `JSX-тег` / `JSX tag`;
- event attributes use `type: 'function'`, detail `Событие` / `Event`;
- other attributes use `type: 'property'`, detail `Атрибут` / `Attribute`;
- fixed values use `type: 'enum'`, detail `Значение` / `Value`.

Filter by case-insensitive `startsWith(prefix)`. Attribute options are ordered as tag-specific, global, events; exclude names in `existingAttributes`. Return `validFor` patterns restricted to the current kind.

- [ ] **Step 4: Implement smart `apply` functions**

Use `snippetCompletion` for cursor placement and custom `apply` functions where existing delimiters must be consumed. Add `pickedCompletion.of(completion)` to every custom transaction.

Templates:

```js
const pairedTag = (name) => `${name}>\${}</${name}>`
const voidTag = (name) => `${name} \${}/>`
const attribute = (name) => name.startsWith('on')
  ? `${name}={() => {\${}}}`
  : `${name}="\${}"`
```

Value insertion replaces only the current value prefix and preserves an existing closing quote. Each option sets `inlineText` to the exact suffix that would be inserted from the current cursor.

- [ ] **Step 5: Run tests and commit**

Run: `npm test -- src/editor/jsxCompletions.test.js`

Expected: PASS.

```bash
git add react-js-playground/src/editor/jsxCompletions.js react-js-playground/src/editor/jsxCompletions.test.js
git commit -m "feat: добавить умные JSX-подсказки"
```

### Task 3: Интеграция списка и клавиатуры

**Files:**
- Modify: `react-js-playground/src/editor/editorExtensions.js`
- Modify: `react-js-playground/src/editor/editorExtensions.test.js`
- Modify: `react-js-playground/src/editor/CodeEditor.test.jsx`

**Interfaces:**
- Consumes: `jsxCompletionSource(context, language)`.
- Produces: JSX language data that merges member, React and JSX options.

- [ ] **Step 1: Add failing integration tests**

Extend `completionLabels` so it can assert:

```js
await expect(completionLabels('jsx', 'export default () => <inp'))
  .resolves.toContain('input')
await expect(completionLabels('jsx', 'export default () => <input type="em'))
  .resolves.toContain('email')
await expect(completionLabels('javascript', 'const value = "<inp"'))
  .resolves.not.toContain('input')
```

In `CodeEditor.test.jsx`, start completion in a JSX editor and verify `Tab` accepts the selected option. Then focus a line without completion and verify `Tab` still inserts two spaces.

- [ ] **Step 2: Run integration tests and verify RED**

Run: `npm test -- src/editor/editorExtensions.test.js src/editor/CodeEditor.test.jsx`

Expected: new JSX and Tab tests FAIL.

- [ ] **Step 3: Wire the contextual source**

Replace the constant JSX language-data extension with a factory that closes over `callbacksRef`:

```js
const jsxCompletionSource = (callbacksRef) => (context) => {
  const member = javascriptMemberCompletionSource(context)
  const react = reactCompletionSource(context)
  const jsx = contextualJsxCompletionSource(
    context,
    callbacksRef.current.interfaceLanguage,
  )
  const results = [member, react, jsx].filter(Boolean)
  if (results.length === 0) return null
  return {
    from: Math.min(...results.map(({ from }) => from)),
    options: results.flatMap(({ options }) => options),
  }
}
```

When JSX context is active, return JSX options only; otherwise retain current React/member behavior. This avoids combining incompatible replacement ranges.

- [ ] **Step 4: Put completion-aware Tab before `indentWithTab`**

```js
{
  key: 'Tab',
  run: (view) => completionStatus(view.state) === 'active'
    ? acceptCompletion(view)
    : false,
},
indentWithTab,
```

Keep `Escape`, `Mod-Shift-f` and `Mod-Enter` behavior unchanged. `Ctrl+Space` remains provided by CodeMirror's completion keymap.

- [ ] **Step 5: Run tests and commit**

Run: `npm test -- src/editor/editorExtensions.test.js src/editor/CodeEditor.test.jsx src/editor/javascriptCompletions.test.js src/editor/reactCompletions.test.js`

Expected: PASS.

```bash
git add react-js-playground/src/editor/editorExtensions.js react-js-playground/src/editor/editorExtensions.test.js react-js-playground/src/editor/CodeEditor.test.jsx
git commit -m "feat: подключить JSX-подсказки к редактору"
```

### Task 4: Серое inline-продолжение

**Files:**
- Create: `react-js-playground/src/editor/jsxInlineCompletion.js`
- Create: `react-js-playground/src/editor/jsxInlineCompletion.test.js`
- Modify: `react-js-playground/src/editor/editorExtensions.js`

**Interfaces:**
- Consumes: `completionStatus(state)`, `selectedCompletion(state)` and completion field `inlineText`.
- Produces: `jsxInlineCompletionExtension` (CodeMirror extension array).

- [ ] **Step 1: Write failing widget tests**

Mount a real `EditorView`, start JSX completion, wait for `completionStatus(state) === 'active'`, and assert `.cm-jsx-inline-completion` contains the expected suffix. Verify it disappears after `Escape`, cursor movement and blur.

```js
expect(parent.querySelector('.cm-jsx-inline-completion'))
  .toHaveTextContent('ut type="text" />')
```

- [ ] **Step 2: Run test and verify RED**

Run: `npm test -- src/editor/jsxInlineCompletion.test.js`

Expected: FAIL because the extension is missing.

- [ ] **Step 3: Implement the view plugin**

Create a `WidgetType` rendering one `span` with class `cm-jsx-inline-completion` and `aria-hidden="true"`. A `ViewPlugin` recalculates decorations when the document, selection, focus or completion state changes:

```js
const completion = completionStatus(view.state) === 'active'
  ? selectedCompletion(view.state)
  : null
const text = view.hasFocus ? completion?.inlineText : ''
return text
  ? Decoration.set([
      Decoration.widget({ widget: new InlineCompletionWidget(text), side: 1 })
        .range(view.state.selection.main.head),
    ])
  : Decoration.none
```

Add a theme rule that uses a subdued theme-aware color and `pointer-events: none`; do not hardcode separate light/dark colors.

- [ ] **Step 4: Add the extension only for JSX and verify tests**

Run: `npm test -- src/editor/jsxInlineCompletion.test.js src/editor/editorExtensions.test.js src/editor/CodeEditor.test.jsx`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add react-js-playground/src/editor/jsxInlineCompletion.js react-js-playground/src/editor/jsxInlineCompletion.test.js react-js-playground/src/editor/editorExtensions.js
git commit -m "feat: добавить inline-подсказки JSX"
```

### Task 5: Регрессия и production-проверка

**Files:**
- Modify only if a failing regression requires a focused fix in files from Tasks 1–4.

**Interfaces:**
- Produces: verified feature branch ready for review and deployment.

- [ ] **Step 1: Run focused editor tests**

Run:

```bash
npm test -- src/editor/jsxCompletionContext.test.js src/editor/jsxCompletions.test.js src/editor/jsxInlineCompletion.test.js src/editor/editorExtensions.test.js src/editor/CodeEditor.test.jsx src/editor/javascriptCompletions.test.js src/editor/reactCompletions.test.js
```

Expected: all focused tests PASS.

- [ ] **Step 2: Run the full quality gate**

Run:

```bash
npm test
npm run lint
npm run build
```

Expected: all tests and lint PASS; Vite produces `dist` successfully.

- [ ] **Step 3: Inspect the final diff**

Run:

```bash
git diff --check
git status --short
git diff --stat
```

Expected: no whitespace errors and only JSX-autocomplete files changed.

- [ ] **Step 4: Commit any final focused fixes**

```bash
git add react-js-playground/src/editor
git commit -m "test: проверить JSX-подсказки редактора"
```

Skip this commit when Step 2 required no additional changes.
