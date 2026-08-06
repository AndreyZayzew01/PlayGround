# React Project Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a persistent React project workspace with a virtual file tree, JSX/CSS editor, local compiler, isolated Preview, and Console/Errors while preserving the existing Web and JavaScript workspaces.

**Architecture:** Keep the saved application project as the source of truth, add a nested React virtual-project model, and expose all file operations as pure immutable functions. Compile the reachable graph from `src/main.jsx` with a lazily imported local Babel chunk, then send only code strings and metadata to a dedicated sandboxed React runner page. Keep React UI and runner state behind focused components/hooks so `App.jsx` remains the mode-level orchestrator.

**Tech Stack:** React 19, Vite 7 multi-page build, CodeMirror 6, `@babel/standalone`, Vitest, Testing Library, sandboxed iframe `postMessage`, localStorage.

## Global Constraints

- Preserve all existing Web and JavaScript behavior and tests.
- Keep the first React version limited to `.js`, `.jsx`, and `.css`, relative imports, `react`, and `react-dom/client`.
- Do not add Redux, Router, Axios, TypeScript, downloads, npm emulation, or a terminal.
- Use the existing 600 ms auto-run and 300 ms save debounce semantics.
- Do not interpolate source code into iframe HTML; send run data with `postMessage`.
- Keep the iframe sandboxed without `allow-same-origin` and reject stale run identities/tokens.
- Preserve the last successful React Preview, Console output, and runtime diagnostics when compilation fails.
- Use test-first steps and run the focused test command before each implementation step.
- Use Russian commit messages, one focused commit after every completed task.

---

## Task 1: Add the saved React project schema and legacy migration

**Files:**

- Create: `react-js-playground/src/reactProject/defaultReactProject.js`
- Create: `react-js-playground/src/reactProject/reactProjectModel.js`
- Create: `react-js-playground/src/reactProject/reactProjectModel.test.js`
- Modify: `react-js-playground/src/project/defaultProject.js`
- Modify: `react-js-playground/src/project/projectStorage.js`
- Modify: `react-js-playground/src/project/projectStorage.test.js`
- Modify: `react-js-playground/src/project/workspaceMode.js`
- Modify: `react-js-playground/src/project/workspaceMode.test.js`

- [ ] **Step 1: Write failing tests for the React workspace mode and starter model**

Add tests that require `react` to normalize as a valid workspace mode and verify the exact starter tree:

```js
expect(createDefaultReactProject()).toMatchObject({
  files: {
    src: { type: 'folder' },
    'src/main.jsx': { type: 'file', content: expect.stringContaining('createRoot') },
    'src/App.jsx': { type: 'file', content: expect.stringContaining('Counter') },
    'src/components': { type: 'folder' },
    'src/components/Counter.jsx': {
      type: 'file',
      content: expect.stringContaining('useState'),
    },
    'src/styles.css': { type: 'file', content: expect.any(String) },
  },
  activeFile: 'src/components/Counter.jsx',
  openFiles: ['src/components/Counter.jsx', 'src/App.jsx'],
  expandedFolders: ['src', 'src/components'],
})
```

- [ ] **Step 2: Write failing persistence and migration tests**

Cover these cases:

- version 1 Web/JS data becomes version 2 without losing `html`, `css`, `javascript`, widths, or shared settings;
- migrated data gets `reactProject: null` and creates the starter only when React mode is first entered;
- valid version 2 React files, tabs, expanded folders, and dimensions round-trip;
- malformed React data is replaced with the starter while valid Web/JS data remains;
- an invalid React active/open/expanded path is repaired without dropping valid files.

Use this persisted root shape:

```js
{
  version: 2,
  html: '<main>Web workspace</main>',
  css: 'main { color: rebeccapurple; }',
  javascript: 'console.log("JavaScript workspace")',
  language: 'ru',
  autoRun: true,
  autoFormat: false,
  workspaceMode: 'react',
  activeEditor: 'html',
  splitRatio: 55,
  editorWidths: [33.3, 33.3, 33.4],
  previewWidth: 65,
  reactProject: createDefaultReactProject(),
}
```

- [ ] **Step 3: Run the focused tests and confirm they fail**

Run:

```powershell
cd react-js-playground
npm test -- src/project/workspaceMode.test.js src/reactProject/reactProjectModel.test.js src/project/projectStorage.test.js
```

Expected: failures for the missing React mode/model and version-2 migration.

- [ ] **Step 4: Implement the starter and normalizer**

Export a stable model API:

```js
export const REACT_ENTRY_PATH = 'src/main.jsx'
export const DEFAULT_REACT_EXPLORER_WIDTH = 22
export const DEFAULT_REACT_SPLIT_RATIO = 58
export const DEFAULT_REACT_PREVIEW_WIDTH = 65

export function createDefaultReactProject() {
  return {
    files: {
      src: { type: 'folder' },
      'src/main.jsx': { type: 'file', content: STARTER_MAIN },
      'src/App.jsx': { type: 'file', content: STARTER_APP },
      'src/components': { type: 'folder' },
      'src/components/Counter.jsx': { type: 'file', content: STARTER_COUNTER },
      'src/styles.css': { type: 'file', content: STARTER_CSS },
    },
    activeFile: 'src/components/Counter.jsx',
    openFiles: ['src/components/Counter.jsx', 'src/App.jsx'],
    expandedFolders: ['src', 'src/components'],
    explorerWidth: DEFAULT_REACT_EXPLORER_WIDTH,
    splitRatio: DEFAULT_REACT_SPLIT_RATIO,
    previewWidth: DEFAULT_REACT_PREVIEW_WIDTH,
  }
}
export function normalizeReactProject(value) {
  // Returns { project, recovered }.
}
export function ensureReactProject(project) {
  return project.reactProject
    ? project
    : { ...project, reactProject: createDefaultReactProject() }
}
```

The normalizer must preserve valid file content, repair UI-only paths and dimensions, require the immutable `src` folder, and replace structurally invalid file maps atomically.

- [ ] **Step 5: Implement version-2 loading while retaining the existing storage key**

Keep `STORAGE_KEY = 'html-css-js-playground:v1'` so deployed users are migrated in place. Accept version 1 and version 2; always return version 2 from `loadProject`. Add `reactProject: null` to a fresh Web project and call `normalizeReactProject` only when nested React data exists.

- [ ] **Step 6: Run focused tests**

Run the command from Step 3.

Expected: all focused tests pass.

- [ ] **Step 7: Commit**

```powershell
git add react-js-playground/src/project react-js-playground/src/reactProject
git commit -m "feat: добавить модель React-проекта"
```

---

## Task 2: Implement atomic virtual file-system operations

**Files:**

- Create: `react-js-playground/src/reactProject/virtualFileSystem.js`
- Create: `react-js-playground/src/reactProject/virtualFileSystem.test.js`

- [ ] **Step 1: Write failing path and file-operation tests**

Test normalization/rejection of empty paths, backslashes, `.`, `..`, duplicate siblings, unsupported file extensions, and attempts to rename/delete `src`. Test successful create/rename/delete without mutating the input object.

Include subtree behavior:

```js
const result = renameNode(project, 'src/components', 'ui')

expect(result).toMatchObject({ ok: true })
expect(result.project.files['src/ui/Counter.jsx']).toEqual(
  project.files['src/components/Counter.jsx'],
)
expect(result.project.activeFile).toBe('src/ui/Counter.jsx')
expect(result.project.openFiles).toContain('src/ui/Counter.jsx')
expect(result.project.expandedFolders).toContain('src/ui')
```

Also test that rename does not alter import source text and that deleting the active subtree chooses the next open supported file, then `src/App.jsx`, then any supported file.

- [ ] **Step 2: Run the focused test and confirm failure**

```powershell
cd react-js-playground
npm test -- src/reactProject/virtualFileSystem.test.js
```

Expected: module-not-found failure.

- [ ] **Step 3: Implement the immutable operation contract**

```js
export const SUPPORTED_SOURCE_EXTENSIONS = new Set(['.js', '.jsx', '.css'])
```

Export `validateNodeName`, `createNode`, `renameNode`, `deleteNode`, `openFile`,
`closeFile`, `toggleFolder`, `updateFileContent`, and `buildFileTree`.
Validation returns `{ ok: false, code }`; successful mutations return a new
`project` in `{ ok: true, project }` and never mutate the input.

Unsupported files may remain visible after loading, but `createNode` must reject them with the `extension` code.

- [ ] **Step 4: Run focused tests**

Expected: all virtual-file-system tests pass.

- [ ] **Step 5: Commit**

```powershell
git add react-js-playground/src/reactProject/virtualFileSystem.*
git commit -m "feat: добавить операции виртуальной файловой системы"
```

---

## Task 3: Extend CodeMirror for path-based JSX editing

**Files:**

- Create: `react-js-playground/src/editor/reactCompletions.js`
- Create: `react-js-playground/src/editor/reactCompletions.test.js`
- Modify: `react-js-playground/src/editor/editorExtensions.js`
- Modify: `react-js-playground/src/editor/editorExtensions.test.js`
- Modify: `react-js-playground/src/editor/CodeEditor.jsx`
- Modify: `react-js-playground/src/editor/CodeEditor.test.jsx`

- [ ] **Step 1: Write failing JSX and source-id tests**

Require `.js`/`.jsx` React files to parse JSX, expose React completion entries such as `useState`, `useEffect`, `StrictMode`, and `createRoot`, and report diagnostics against a file path instead of a generic language:

```jsx
<CodeEditor
  key="src/App.jsx"
  language="jsx"
  sourceId="src/App.jsx"
  ariaLabel="src/App.jsx code editor"
  value={'export default () => <main />'}
  onDiagnosticsChange={onDiagnosticsChange}
  {...callbacks}
/>
```

Assert that blur and format callbacks receive `src/App.jsx`, and that a reveal with `source: 'src/App.jsx'` focuses the editor.

- [ ] **Step 2: Run focused tests and confirm failure**

```powershell
cd react-js-playground
npm test -- src/editor/reactCompletions.test.js src/editor/editorExtensions.test.js src/editor/CodeEditor.test.jsx
```

Expected: missing JSX dialect/source-id support.

- [ ] **Step 3: Add the editor interface without breaking existing callers**

Use defaults so current Web/JS editors remain unchanged:

```js
function ReactActiveFileEditor({
  activeFile,
  content,
  diagnostics,
  reveal,
  callbacks,
}) {
  const language = activeFile.endsWith('.css') ? 'css' : 'jsx'
  return <CodeEditor
    key={activeFile}
    language={language}
    sourceId={activeFile}
    ariaLabel={`${activeFile} code editor`}
    value={content}
    diagnostics={diagnostics}
    reveal={reveal}
    {...callbacks}
  />
}
```

Add `jsx: javascript({ jsx: true })`; route parser diagnostics, lint filtering, reveal, blur, and format through `sourceId`. Mount the React editor with `key={activeFile}` so switching between JSX and CSS creates the correct CodeMirror language state.

- [ ] **Step 4: Add React completions only to the JSX dialect**

```js
export const reactCompletionSource = (context) => ({
  from: context.matchBefore(/\w*/)?.from ?? context.pos,
  options: [
    { label: 'useState', type: 'function', detail: 'React Hook' },
    { label: 'useEffect', type: 'function', detail: 'React Hook' },
    { label: 'StrictMode', type: 'class', detail: 'React component' },
    { label: 'createRoot', type: 'function', detail: 'react-dom/client' },
  ],
})
```

Compose it with the existing JavaScript member completion source; do not remove `array.length` and other current member completions.

- [ ] **Step 5: Run focused tests and the existing JavaScript completion tests**

```powershell
npm test -- src/editor/reactCompletions.test.js src/editor/editorExtensions.test.js src/editor/CodeEditor.test.jsx src/editor/javascriptCompletions.test.js
```

Expected: all focused editor tests pass.

- [ ] **Step 6: Commit**

```powershell
git add react-js-playground/src/editor
git commit -m "feat: добавить JSX-редактирование React-файлов"
```

---

## Task 4: Build the hybrid header and accessible settings popover

**Files:**

- Create: `react-js-playground/src/components/ModeSwitcher.jsx`
- Create: `react-js-playground/src/components/ModeSwitcher.test.jsx`
- Create: `react-js-playground/src/components/SettingsPopover.jsx`
- Create: `react-js-playground/src/components/SettingsPopover.test.jsx`
- Modify: `react-js-playground/src/components/Toolbar.jsx`
- Modify: `react-js-playground/src/components/Toolbar.test.jsx`
- Modify: `react-js-playground/src/i18n/i18n.js`
- Modify: `react-js-playground/src/i18n/i18n.test.js`
- Modify: `react-js-playground/src/App.css`

- [ ] **Step 1: Write failing interaction/accessibility tests**

Require a radiogroup-style segmented switcher with Web, JS, React; verify arrow-key selection, `aria-checked`, and callback values. Require the settings button to open a localized popover containing language, auto-run, auto-format, and reset, and to close with Escape/outside click while returning focus.

- [ ] **Step 2: Run focused tests and confirm failure**

```powershell
cd react-js-playground
npm test -- src/components/ModeSwitcher.test.jsx src/components/SettingsPopover.test.jsx src/components/Toolbar.test.jsx src/i18n/i18n.test.js
```

Expected: missing components and translations.

- [ ] **Step 3: Implement a controlled mode switcher**

```jsx
<ModeSwitcher
  language={language}
  value={workspaceMode}
  options={['web', 'javascript', 'react']}
  onChange={onWorkspaceModeChange}
/>
```

Use one tab stop, arrow keys, Home/End, and visible focus. Keep `Format all`, Settings, and `Run` in the header.

- [ ] **Step 4: Implement the settings popover**

The reset button calls `onReset` and closes the popover. Labels come only from `t(language, key)`. Add Russian and English keys for modes, files, settings, React errors, and runner status now so later components never hardcode user-facing strings.

- [ ] **Step 5: Run focused tests**

Expected: all header/i18n tests pass.

- [ ] **Step 6: Commit**

```powershell
git add react-js-playground/src/components react-js-playground/src/i18n react-js-playground/src/App.css
git commit -m "feat: добавить гибридную панель режимов"
```

---

## Task 5: Build the React file explorer and editor tabs

**Files:**

- Create: `react-js-playground/src/reactProject/ReactFileExplorer.jsx`
- Create: `react-js-playground/src/reactProject/ReactFileExplorer.test.jsx`
- Create: `react-js-playground/src/reactProject/ReactEditorTabs.jsx`
- Create: `react-js-playground/src/reactProject/ReactEditorTabs.test.jsx`
- Modify: `react-js-playground/src/App.css`

- [ ] **Step 1: Write failing file-tree tests**

Test folder-first rendering, expand/collapse, opening a file, keyboard Up/Down/Left/Right/Home/End, create-file/create-folder forms, inline rename validation, and confirmed deletion. Mock `window.confirm` only at the component boundary.

The controlled explorer interface is:

```jsx
<ReactFileExplorer
  language="ru"
  project={reactProject}
  selectedPath={selectedPath}
  onSelectPath={setSelectedPath}
  onOpenFile={handleOpenFile}
  onToggleFolder={handleToggleFolder}
  onCreateNode={handleCreateNode}
  onRenameNode={handleRenameNode}
  onDeleteNode={handleDeleteNode}
/>
```

- [ ] **Step 2: Write failing tab tests**

Test active-tab selection, closing without deleting, keyboard navigation, and an empty-editor state when no supported files remain.

- [ ] **Step 3: Run focused tests and confirm failure**

```powershell
cd react-js-playground
npm test -- src/reactProject/ReactFileExplorer.test.jsx src/reactProject/ReactEditorTabs.test.jsx
```

Expected: missing components.

- [ ] **Step 4: Implement the explorer as a WAI-ARIA tree**

Use `role="tree"`, `role="treeitem"`, `aria-expanded` on folders, roving `tabIndex`, and a flattened visible-node list for keyboard movement. Action forms must display localized validation from the operation error code and must not mutate the tree until the operation returns `{ ok: true }`.

- [ ] **Step 5: Implement editor tabs as a WAI-ARIA tablist**

Closing the active tab delegates selection repair to `closeFile`; the close icon gets a separate localized accessible name. Do not overload tab activation with deletion.

- [ ] **Step 6: Add desktop and mobile visual states**

Add the approved compact explorer, file/folder icons using CSS/Unicode-free accessible decoration, active-file highlighting, tabs, empty state, and touch targets. Do not implement the drawer yet; Task 9 owns responsive orchestration.

- [ ] **Step 7: Run focused tests**

Expected: all explorer/tab tests pass.

- [ ] **Step 8: Commit**

```powershell
git add react-js-playground/src/reactProject react-js-playground/src/App.css
git commit -m "feat: добавить проводник React-проекта"
```

---

## Task 6: Resolve the React dependency graph and lazily compile JSX

**Files:**

- Modify: `react-js-playground/package.json`
- Modify: `react-js-playground/package-lock.json`
- Create: `react-js-playground/src/reactProject/moduleResolver.js`
- Create: `react-js-playground/src/reactProject/moduleResolver.test.js`
- Create: `react-js-playground/src/reactProject/reactCompilerLoader.js`
- Create: `react-js-playground/src/reactProject/reactCompilerLoader.test.js`
- Create: `react-js-playground/src/reactProject/compileReactProject.js`
- Create: `react-js-playground/src/reactProject/compileReactProject.test.js`

- [ ] **Step 1: Install the local compiler**

```powershell
cd react-js-playground
npm install @babel/standalone
```

Expected: `package.json` and lockfile add `@babel/standalone` as a runtime dependency.

- [ ] **Step 2: Write failing pure resolver tests**

Cover explicit extensions, extension fallback (`.js`, `.jsx`), directory fallback (`/index.js`, `/index.jsx`), CSS imports, root escape, missing files, allowed packages, unsupported bare packages, and circular CSS imports.

Use this result contract:

```js
resolveModuleSpecifier({ importer: 'src/App.jsx', specifier: './components/Counter', files })
// { ok: true, id: 'src/components/Counter.jsx', kind: 'javascript' }

resolveModuleSpecifier({ importer: 'src/App.jsx', specifier: 'redux', files })
// { ok: false, code: 'react.unsupportedPackage', variables: { package: 'redux' } }
```

- [ ] **Step 3: Write failing loader tests**

Inject an importer so the loader can prove single-flight caching and retry after rejection:

```js
const loader = createReactCompilerLoader(() => import('@babel/standalone'))
await Promise.all([loader.load(), loader.load()])
expect(importer).toHaveBeenCalledOnce()
```

- [ ] **Step 4: Write failing compiler tests**

Compile the starter and assert:

- reachable JS/JSX modules become CommonJS-style code strings;
- dependencies map original specifiers to normalized module IDs;
- CSS is combined once in deterministic traversal order;
- `import React from 'react'`, `import * as React`, named Hooks, and `export default` compile;
- compiler-generated `react/jsx-runtime` is marked as an internal runtime dependency;
- user-authored `react/jsx-runtime` remains unsupported;
- dynamic `import()` yields a positioned diagnostic;
- syntax/import errors carry `source`, line, column, and range where available.

- [ ] **Step 5: Run tests and confirm failure**

```powershell
npm test -- src/reactProject/moduleResolver.test.js src/reactProject/reactCompilerLoader.test.js src/reactProject/compileReactProject.test.js
```

Expected: missing resolver/compiler modules.

- [ ] **Step 6: Implement the resolver and graph walker**

Export:

```js
export const USER_RUNTIME_PACKAGES = new Set(['react', 'react-dom/client'])
```

Export `resolveModuleSpecifier({ importer, specifier, files })` and
`buildDependencyGraph({ files, entryPath, inspectModule })`. The resolver
returns either `{ ok: true, id, kind }` or `{ ok: false, diagnostic }`; the
graph builder returns `{ modules, styles, diagnostics }` in deterministic
depth-first order.

Use a module state map (`visiting`, `visited`) so JavaScript cycles are accepted with runtime cache semantics and CSS cycles produce `react.circularCss`.

- [ ] **Step 7: Implement retryable lazy compiler loading**

```js
export function createReactCompilerLoader(importCompiler) {
  let pending = null
  return {
    load() {
      pending ??= importCompiler()
        .then((module) => module.default ?? module)
        .catch((error) => {
          pending = null
          throw error
        })
      return pending
    },
  }
}

export const reactCompilerLoader = createReactCompilerLoader(
  () => import('@babel/standalone'),
)
```

The static `import()` expression gives Vite a separate compiler chunk; do not import Babel from any Web/JS module.

- [ ] **Step 8: Implement project compilation**

```js
export async function compileReactProject(reactProject) {
  // {
  //   ok: true,
  //   entry: 'src/main.jsx',
  //   modules: { [path]: { code, dependencies } },
  //   css: expect.any(String),
  //   sources: { [path]: originalSource },
  // }
  // or { ok: false, diagnostics }
}
```

Use Babel presets `env` with CommonJS modules and `react` with automatic JSX runtime plus inline source maps. Inspect imports/exports before transformation, reject dynamic imports, and resolve only user-authored specifiers. Add the compiler's private `react/jsx-runtime` dependency after transformation rather than exposing it to source imports.

- [ ] **Step 9: Run focused tests and verify lazy chunking in production**

```powershell
npm test -- src/reactProject/moduleResolver.test.js src/reactProject/reactCompilerLoader.test.js src/reactProject/compileReactProject.test.js
npm run build
```

Expected: tests pass; build output contains a separate Babel compiler chunk and no build errors.

- [ ] **Step 10: Commit**

```powershell
git add react-js-playground/package.json react-js-playground/package-lock.json react-js-playground/src/reactProject
git commit -m "feat: добавить компиляцию React-проекта"
```

---

## Task 7: Add the isolated React runner page and protocol

**Files:**

- Create: `react-js-playground/react-runner.html`
- Create: `react-js-playground/src/reactRunner/reactMessageProtocol.js`
- Create: `react-js-playground/src/reactRunner/reactMessageProtocol.test.js`
- Create: `react-js-playground/src/reactRunner/serializeForMessage.js`
- Create: `react-js-playground/src/reactRunner/serializeForMessage.test.js`
- Create: `react-js-playground/src/reactRunner/executeReactProject.js`
- Create: `react-js-playground/src/reactRunner/executeReactProject.test.js`
- Create: `react-js-playground/src/reactRunner/main.jsx`
- Create: `react-js-playground/src/reactRunner/ReactPreviewPane.jsx`
- Create: `react-js-playground/src/reactRunner/ReactPreviewPane.test.jsx`
- Modify: `react-js-playground/vite.config.js`
- Modify: `react-js-playground/src/App.css`

- [ ] **Step 1: Write failing protocol tests**

Require active iframe window, channel, run ID, token, and generation to match. Accept only `ready`, `console`, `runtime-error`, `unhandled-rejection`, and `complete`. Reject stale identities exactly as the current preview does.

```js
export function createReactRunDescriptor(compiled, identity, generation) {
  return {
    channel: 'react-playground',
    runId: identity.runId,
    token: identity.token,
    generation,
    entry: compiled.entry,
    modules: compiled.modules,
    css: compiled.css,
    sources: compiled.sources,
  }
}
```

- [ ] **Step 2: Write failing module-runtime tests**

Inject fake React runtimes and a fake document. Test CommonJS cache cycles, relative dependency lookup, default/named/namespace import output, CSS injection, missing module errors, console forwarding, and root recreation. Assert that source strings are passed to `new Function` only inside the sandbox-side runtime.

- [ ] **Step 3: Write failing Preview component tests**

Test that the iframe uses:

```jsx
<iframe
  title={labels.frame}
  sandbox="allow-scripts"
  src={`${import.meta.env.BASE_URL}react-runner.html`}
/>
```

Test fresh iframe generation for every successful run, queued postMessage until `ready`, reload/open-separate actions, and event forwarding.

- [ ] **Step 4: Run focused tests and confirm failure**

```powershell
cd react-js-playground
npm test -- src/reactRunner/reactMessageProtocol.test.js src/reactRunner/serializeForMessage.test.js src/reactRunner/executeReactProject.test.js src/reactRunner/ReactPreviewPane.test.jsx
```

Expected: missing runner files.

- [ ] **Step 5: Implement the sandbox-side module runtime**

```js
export function executeReactProject({ descriptor, runtimes, targetDocument, emit }) {
  const cache = new Map()
  const runtimeModules = new Map([
    ['react', runtimes.React],
    ['react-dom/client', runtimes.ReactDOMClient],
    ['react/jsx-runtime', runtimes.ReactJsxRuntime],
  ])

  function load(id) {
    if (runtimeModules.has(id)) return runtimeModules.get(id)
    if (cache.has(id)) return cache.get(id).exports
    const record = descriptor.modules[id]
    if (!record) throw new Error(`Module not found: ${id}`)
    const module = { exports: {} }
    cache.set(id, module)
    const localRequire = (specifier) => load(record.dependencies[specifier])
    const factory = new Function('module', 'exports', 'require', record.code)
    factory(module, module.exports, localRequire)
    return module.exports
  }

  // Reset document, inject CSS, install console/error bridges, then load entry.
}
```

Implement the current console-value behavior in `serializeForMessage.js` with
explicit depth, item-count, string-length, and circular-reference limits. Use
it for every emitted console argument, remove listeners on the next generation,
and emit normalized errors instead of allowing them to escape into the app.

- [ ] **Step 6: Implement the runner entry and React Preview pane**

`main.jsx` imports pinned `react`, `react-dom/client`, and `react/jsx-runtime`, sends `ready`, accepts only valid descriptors, and replaces cleanup state per generation. `ReactPreviewPane` owns the iframe key/generation and never writes source into `srcDoc`.

- [ ] **Step 7: Configure a Vite multi-page build**

Use resolved file paths for both HTML entries:

```js
import { fileURLToPath, URL } from 'node:url'

build: {
  rollupOptions: {
    input: {
      app: fileURLToPath(new URL('./index.html', import.meta.url)),
      reactRunner: fileURLToPath(new URL('./react-runner.html', import.meta.url)),
    },
  },
},
```

- [ ] **Step 8: Run runner tests and production build**

```powershell
npm test -- src/reactRunner/reactMessageProtocol.test.js src/reactRunner/serializeForMessage.test.js src/reactRunner/executeReactProject.test.js src/reactRunner/ReactPreviewPane.test.jsx
npm run build -- --base=/PlayGround/
```

Expected: tests pass and `dist/react-runner.html` references valid `/PlayGround/assets/...` files.

- [ ] **Step 9: Commit**

```powershell
git add react-js-playground/react-runner.html react-js-playground/vite.config.js react-js-playground/src/reactRunner react-js-playground/src/App.css
git commit -m "feat: добавить изолированный React-превью"
```

---

## Task 8: Compose the React workspace shell and controlled layout

**Files:**

- Create: `react-js-playground/src/reactProject/ReactWorkspace.jsx`
- Create: `react-js-playground/src/reactProject/ReactWorkspace.test.jsx`
- Create: `react-js-playground/src/layout/HorizontalResizeHandle.jsx`
- Create: `react-js-playground/src/layout/HorizontalResizeHandle.test.jsx`
- Modify: `react-js-playground/src/output/OutputPanel.jsx`
- Modify: `react-js-playground/src/output/OutputPanel.test.jsx`
- Modify: `react-js-playground/src/App.jsx`
- Modify: `react-js-playground/src/App.test.jsx`
- Modify: `react-js-playground/src/App.css`

- [ ] **Step 1: Write failing output-tab tests**

Add `visibleTabs` with a backwards-compatible default:

```jsx
<OutputPanel
  visibleTabs={['console', 'errors']}
  {...props}
/>
```

Test that keyboard navigation wraps over only visible tabs and that removing the active Result tab selects Console. Existing callers must still render all three tabs.

- [ ] **Step 2: Write failing layout tests**

Require Explorer/Editor in the top row, Preview/Output in the bottom row, three independent controlled dimensions, and localized separators. Test mouse/keyboard resize and double-click reset for `explorerWidth`, `splitRatio`, and `previewWidth`.

- [ ] **Step 3: Run focused tests and confirm failure**

```powershell
cd react-js-playground
npm test -- src/output/OutputPanel.test.jsx src/layout/HorizontalResizeHandle.test.jsx src/reactProject/ReactWorkspace.test.jsx
```

Expected: missing visible-tab/layout support.

- [ ] **Step 4: Make OutputPanel tabs data-driven**

```js
const allTabs = ['console', 'errors', 'result']

export function OutputPanel({ visibleTabs = allTabs, ...props }) {
  const tabs = allTabs.filter((tab) => visibleTabs.includes(tab))
  // Repair activeTab in an effect and use tabs for keyboard navigation/rendering.
}
```

- [ ] **Step 5: Extract a reusable horizontal separator**

Move the current keyboard/pointer semantics from `App.jsx` into a controlled `HorizontalResizeHandle` that accepts `value`, `minimum`, `maximum`, `onChange`, and `onReset`. Preserve pointer capture/lost-capture behavior already covered by `App.test.jsx`.

- [ ] **Step 6: Implement the controlled React workspace**

```jsx
<ReactWorkspace
  language={language}
  project={reactProject}
  diagnostics={diagnostics}
  reveal={reveal}
  logs={logs}
  run={run}
  onProjectChange={onProjectChange}
  onRun={onRun}
  onFormatFile={onFormatFile}
  onEditorBlur={onEditorBlur}
  onDiagnosticsChange={onDiagnosticsChange}
  onOpenDiagnostic={onOpenDiagnostic}
  onPreviewEvent={onPreviewEvent}
/>
```

Wire `ReactFileExplorer`, `ReactEditorTabs`, keyed `CodeEditor`, `ReactPreviewPane`, `ResizablePanelGroup`, `HorizontalResizeHandle`, and `OutputPanel visibleTabs={['console', 'errors']}`. The shell stays controlled; file mutations are performed by Task 2 functions.

- [ ] **Step 7: Run focused tests plus existing layout tests**

```powershell
npm test -- src/output/OutputPanel.test.jsx src/layout/HorizontalResizeHandle.test.jsx src/layout/ResizablePanelGroup.test.jsx src/reactProject/ReactWorkspace.test.jsx src/App.test.jsx
```

Expected: new and existing layout behavior passes.

- [ ] **Step 8: Commit**

```powershell
git add react-js-playground/src/layout react-js-playground/src/output react-js-playground/src/reactProject react-js-playground/src/App.css react-js-playground/src/App.jsx
git commit -m "feat: собрать рабочую область React"
```

---

## Task 9: Integrate React run state, formatting, diagnostics, and persistence

**Files:**

- Create: `react-js-playground/src/reactProject/useReactWorkspace.js`
- Create: `react-js-playground/src/reactProject/useReactWorkspace.test.jsx`
- Modify: `react-js-playground/src/diagnostics/diagnostics.js`
- Modify: `react-js-playground/src/diagnostics/diagnostics.test.js`
- Modify: `react-js-playground/src/editor/formatSource.js`
- Modify: `react-js-playground/src/editor/formatSource.test.js`
- Modify: `react-js-playground/src/App.jsx`
- Modify: `react-js-playground/src/App.test.jsx`

- [ ] **Step 1: Write failing orchestration tests**

Add integration tests for:

- first React switch lazily creates and persists the starter;
- switching Web/JS/React preserves independent source and dimensions;
- a manual React run compiles and sends a descriptor;
- 600 ms auto-run reacts to content and file-system changes;
- manual Run cancels a pending auto-run;
- failed compilation keeps the last successful run/logs/runtime diagnostics and adds current compile diagnostics;
- the next successful run replaces old React output;
- React reset affects only React files/layout;
- clicking a positioned diagnostic opens the source file/tab and reveals its range;
- `Format all` formats every supported React file independently and keeps files that fail parsing unchanged;
- auto-format on blur formats only the file that lost focus.

- [ ] **Step 2: Write failing diagnostic localization tests**

Add explanation keys for missing entry, missing import, root escape, unsupported package, dynamic import, circular CSS, compile failure, and runner failure. Keep original Babel/runtime messages in `message`.

- [ ] **Step 3: Run focused tests and confirm failure**

```powershell
cd react-js-playground
npm test -- src/reactProject/useReactWorkspace.test.jsx src/diagnostics/diagnostics.test.js src/editor/formatSource.test.js src/App.test.jsx
```

Expected: React orchestration and localized diagnostic failures.

- [ ] **Step 4: Implement the React workspace hook**

```js
export function useReactWorkspace({
  project,
  updateProject,
  language,
  autoRun,
  autoFormat,
}) {
  return {
    run,
    logs,
    diagnostics,
    reveal,
    runProject,
    handleProjectChange,
    handlePreviewEvent,
    handleOpenDiagnostic,
    formatFile,
    formatAll,
    handleEditorBlur,
    reset,
  }
}
```

Keep refs for active run identity, compiler generation, pending auto-run, and last successful output. Ignore stale compile promises and stale iframe events. Do not clear successful output until a new compiled descriptor is accepted.

- [ ] **Step 5: Extend formatting by virtual file path**

```js
export function languageForReactPath(path) {
  return path.endsWith('.css') ? 'css' : 'javascript'
}

export async function formatReactFile(path, content) {
  return formatSource(languageForReactPath(path), content)
}
```

Use the existing Babel Prettier parser for both `.js` and `.jsx`. Format all with `Promise.allSettled`, applying only fulfilled results whose source has not changed since formatting began.

- [ ] **Step 6: Integrate the mode in App**

Render the existing workspace for Web/JS and `ReactWorkspace` for React. Route Toolbar actions to the active workspace. Keep shared language/auto-run/auto-format at the root and persist the nested React model through the existing save debounce.

- [ ] **Step 7: Run focused tests**

Expected: all orchestration/diagnostic/formatting tests pass.

- [ ] **Step 8: Commit**

```powershell
git add react-js-playground/src/App.jsx react-js-playground/src/reactProject react-js-playground/src/diagnostics react-js-playground/src/editor
git commit -m "feat: подключить запуск и сохранение React-проектов"
```

---

## Task 10: Add responsive Files drawer and complete accessibility styling

**Files:**

- Modify: `react-js-playground/src/reactProject/ReactWorkspace.jsx`
- Modify: `react-js-playground/src/reactProject/ReactWorkspace.test.jsx`
- Modify: `react-js-playground/src/reactProject/ReactFileExplorer.jsx`
- Modify: `react-js-playground/src/App.css`
- Modify: `react-js-playground/src/App.styles.test.js`

- [ ] **Step 1: Write failing mobile behavior/style tests**

At the existing `max-width: 899px` breakpoint require:

- a `Files` button controlling a drawer with `aria-expanded`/`aria-controls`;
- focus entering the drawer on open and returning to the button on Escape/close;
- selecting a file closes the drawer and focuses the editor;
- desktop resizers are hidden and do not overwrite persisted dimensions;
- Preview and Output stack vertically;
- touch targets are at least 40 px high.

- [ ] **Step 2: Run focused tests and confirm failure**

```powershell
cd react-js-playground
npm test -- src/reactProject/ReactWorkspace.test.jsx src/App.styles.test.js
```

Expected: drawer and responsive CSS assertions fail.

- [ ] **Step 3: Implement the responsive drawer and final styles**

Use the same explorer instance/data contract in desktop and mobile layouts. Keep drawer-open state transient; do not persist it. Apply the approved visual hierarchy, visible focus, error states, loading state for first compiler load, and runner status without changing the existing dark theme.

- [ ] **Step 4: Run focused tests**

Expected: responsive/accessibility tests pass.

- [ ] **Step 5: Commit**

```powershell
git add react-js-playground/src/reactProject react-js-playground/src/App.css react-js-playground/src/App.styles.test.js
git commit -m "feat: адаптировать React-режим для мобильных"
```

---

## Task 11: Full verification, browser acceptance, documentation, and deployment

**Files:**

- Modify: `react-js-playground/README.md`
- Modify only if verification finds defects: implementation/test files from Tasks 1-10

- [ ] **Step 1: Run the complete automated suite**

```powershell
cd react-js-playground
npm test
npm run lint
npm run build -- --base=/PlayGround/
```

Expected: all tests pass, ESLint reports no errors, and both `dist/index.html` and `dist/react-runner.html` are produced.

- [ ] **Step 2: Run local production preview at the Pages base path**

```powershell
npm run preview -- --host 127.0.0.1
```

Open the URL printed by Vite with `/PlayGround/` appended if necessary.

- [ ] **Step 3: Execute browser acceptance sequentially**

Verify:

1. Web and JS still run and preserve their code.
2. React opens the starter tree and the counter increments.
3. Create `src/components/Greeting.jsx`, import it from `App.jsx`, and see it in Preview.
4. Rename the file, observe an actionable unresolved-import error, update the import, and recover Preview.
5. Delete the component after confirmation and verify tab repair.
6. Test Console and Errors; verify Result is absent only in React mode.
7. Reload and verify mode, files, tabs, expanded folders, and dimensions persist.
8. Resize desktop explorer/Preview/output and verify keyboard separators.
9. Test the mobile Files drawer below 900 px.
10. Confirm the application console has no errors and the runner cannot access parent DOM/storage.

- [ ] **Step 4: Update README**

Document the Web/JS/React modes, supported React imports/extensions, keyboard shortcuts, localStorage persistence, first-version limitations, development command, test command, and GitHub Pages behavior.

- [ ] **Step 5: Re-run complete verification after documentation/fixes**

Run the three commands from Step 1 again. Do not proceed while any command fails.

- [ ] **Step 6: Request focused code review**

Use `superpowers:requesting-code-review` against the full Task 1-10 diff. Resolve findings with `superpowers:receiving-code-review`, rerun Step 1, and keep corrections in focused commits.

- [ ] **Step 7: Commit documentation and final corrections**

```powershell
git add react-js-playground/README.md react-js-playground/src react-js-playground/react-runner.html react-js-playground/vite.config.js react-js-playground/package.json react-js-playground/package-lock.json
git commit -m "docs: описать React-режим Playground"
```

If there are no documentation or correction changes, skip the empty commit.

- [ ] **Step 8: Push and verify GitHub Pages**

```powershell
git push origin main
```

Wait for the Pages workflow to succeed, then repeat the core acceptance checks at:

```text
https://andreyzayzew01.github.io/PlayGround/
```

Expected: the deployed React runner loads from the repository base path and the starter counter works.
