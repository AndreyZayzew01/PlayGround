# React Project Workspace Design

**Date:** 2026-08-06  
**Status:** Approved in conversation; awaiting written-spec review  
**Target:** `react-js-playground`

## Summary

Add a third `React` workspace mode to the existing Web and JavaScript modes.
The React mode is a small, browser-based project workspace: it has a virtual
file system on the left, one active code editor on the right, and Preview plus
Console/Errors below. Users can practice component composition, JSX, CSS,
standard React imports, Hooks, folder structure, and relative imports without
installing packages or running a local development server.

The top-level interface uses the approved hybrid layout: the modes `Web`, `JS`,
and `React` remain visible in a compact segmented switcher; primary actions stay
in the header; infrequent settings move into a settings popover.

## Goals

- Teach realistic React project structure in addition to component syntax.
- Support a multi-file React project with editable files and folders.
- Support standard `import` syntax and `export default`.
- Support both named Hooks and namespace access such as `React.useState(...)`.
- Compile JSX and run the project entirely in the browser.
- Keep the React runner isolated from the Playground application.
- Preserve React, Web, and JavaScript work independently in `localStorage`.
- Keep the existing Web and JavaScript behavior intact.
- Load the React compiler only when React mode is first opened or run.

## Non-goals for the first version

- Downloading or exporting a project.
- npm installation, `package.json`, or a terminal.
- Third-party packages such as Redux, React Router, Axios, or UI libraries.
- TypeScript and TSX.
- CSS Modules, Sass, PostCSS configuration, or CSS-in-JS tooling.
- Drag-and-drop file reordering or moving.
- Multiple independent React projects.
- Collaborative or cloud storage.
- Adding a file tree to the plain JavaScript workspace.

## Workspace navigation and header

The header contains:

1. product title and save status;
2. an accessible segmented mode switcher: `Web`, `JS`, `React`;
3. `Format all`;
4. settings button;
5. `Run` as the primary action.

The settings popover contains:

- interface language;
- auto-run;
- auto-format on editor blur;
- reset for the active workspace.

Language, auto-run, and auto-format remain shared settings across all modes.
Reset affects only the active workspace's source code and layout. Switching
modes never clears code or panel dimensions.

The current workspace mode is saved. A reload restores the same mode when its
data is valid and falls back to Web mode when it is not.

## React desktop layout

React mode uses this hierarchy:

```text
Header: Web | JS | React | Format all | Settings | Run
└── Main workspace
    ├── Top area
    │   ├── Virtual file explorer
    │   ├── Resizable vertical divider
    │   └── Active-file editor with open-file tabs
    ├── Resizable horizontal divider
    └── Bottom area
        ├── Preview
        ├── Resizable vertical divider
        └── Console | Errors
```

The file explorer width, editor/output height ratio, and preview/output width
are independently resizable and persisted. The React workspace does not show a
separate HTML editor. The runner creates its own root document.

The `Result` tab is hidden in React mode because the rendered component is the
result and is already visible in Preview. Web and JavaScript modes retain the
existing Result tab.

## Responsive layout

At widths below the existing mobile breakpoint, the file explorer becomes a
toggleable `Files` drawer instead of permanently consuming horizontal space.
The active-file editor remains the primary top area. Preview and Output stack
vertically, matching the existing responsive behavior. File actions remain
keyboard-accessible and have touch-sized targets.

## Starter project

The initial React project demonstrates component composition and `useState`:

```text
src/
├── components/
│   └── Counter.jsx
├── App.jsx
├── main.jsx
└── styles.css
```

`src/main.jsx` is a realistic entry point and may import both React and
`react-dom/client`:

```jsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

`src/App.jsx` composes the starter component:

```jsx
import Counter from './components/Counter.jsx'

export default function App() {
  return (
    <main className="app">
      <h1>React Playground</h1>
      <Counter />
    </main>
  )
}
```

`Counter.jsx` uses the modern named import form:

```jsx
import { useState } from 'react'

export default function Counter() {
  const [count, setCount] = useState(0)

  return (
    <button onClick={() => setCount((value) => value + 1)}>
      Pressed: {count}
    </button>
  )
}
```

The runtime also accepts default and namespace imports for object-style React
APIs:

```jsx
import * as React from 'react'

export default function Counter() {
  const [count, setCount] = React.useState(0)
  return <button onClick={() => setCount(count + 1)}>{count}</button>
}
```

```jsx
import React from 'react'

export default function Counter() {
  const [count, setCount] = React.useState(0)
  return <button onClick={() => setCount(count + 1)}>{count}</button>
}
```

## Virtual file-system model

The persisted React project uses normalized paths in a flat map:

```js
{
  files: {
    'src': { type: 'folder' },
    'src/main.jsx': { type: 'file', content: '...' },
    'src/App.jsx': { type: 'file', content: '...' },
    'src/components': { type: 'folder' },
    'src/components/Counter.jsx': { type: 'file', content: '...' },
    'src/styles.css': { type: 'file', content: '...' },
  },
  activeFile: 'src/components/Counter.jsx',
  openFiles: ['src/components/Counter.jsx', 'src/App.jsx'],
  expandedFolders: ['src', 'src/components'],
  explorerWidth: 22,
  splitRatio: 58,
  previewWidth: 65,
}
```

Paths always use `/`, are relative to the virtual project root, and cannot
contain empty segments, `.` or `..`. The root `src` folder cannot be renamed or
deleted. File and folder names must be unique among siblings.

The first version accepts `.js`, `.jsx`, and `.css` files. A file without a
supported extension remains visible in the tree but cannot be compiled or used
as a module; creation UI explains the supported extensions before saving.

## File explorer behavior

The explorer supports:

- create file inside the selected folder;
- create folder inside the selected folder;
- rename a file or folder inline;
- delete a file or folder after confirmation;
- expand and collapse folders;
- open a file in an editor tab;
- close an editor tab without deleting the file.

Creating or renaming validates the complete destination subtree before making
one atomic state update. Renaming a folder updates every descendant path and
all open/active/expanded paths. It does not rewrite import statements; broken
imports intentionally appear as actionable diagnostics so users learn to keep
module paths consistent.

Deleting a folder removes its descendants and closes their tabs. If the active
file is removed, the editor activates the nearest remaining open source file,
then `src/App.jsx`, then any remaining supported file. Deleting `main.jsx` is
allowed; running then reports that the entry file is missing. Reset restores the
complete starter project after confirmation.

## Editor behavior

Only one file is edited at a time. Open files appear as tabs above the editor.
CodeMirror language mode is selected from the extension:

- `.js` and `.jsx`: JavaScript with JSX;
- `.css`: CSS.

Existing editor behavior is reused where applicable:

- Tab and Shift+Tab indent/outdent code;
- completion includes JavaScript, DOM, JSX, and supported React APIs;
- `Ctrl/Cmd+Enter` runs the React project;
- `Ctrl/Cmd+Shift+F` formats the active file;
- auto-format formats only the file losing focus;
- `Format all` formats all supported files without modifying files that fail to
  parse.

Clicking a positioned diagnostic opens the corresponding file, activates its
tab, focuses the editor, and selects the reported range.

## Supported modules

The module resolver accepts:

- relative imports within the virtual project;
- `react`;
- `react-dom/client`.

`react-dom/client` is treated as part of the standard React runtime, not as a
third-party library. All other bare package specifiers produce a localized
`Unsupported package` diagnostic.

The `react` runtime shim exposes named exports, a namespace object, and a
default React object so all approved import forms behave consistently.

Relative resolution supports explicit `.js`, `.jsx`, and `.css` paths. For an
extensionless path it tries `.js`, `.jsx`, then `/index.js` and `/index.jsx`.
Imports cannot escape the virtual project root. Circular JavaScript module
imports use normal module-cache semantics; circular CSS imports are rejected
with a diagnostic.

CSS imports contribute their content to the run's stylesheet and expose no
JavaScript exports. The first version does not support dynamic `import()`.

## Compilation and runner architecture

The recommended implementation has three isolated parts:

1. **Project model and resolver** validate the virtual tree, walk the dependency
   graph from `src/main.jsx`, and return source modules, styles, and diagnostics.
2. **Lazy React compiler** dynamically loads a local JSX/module compiler only
   when React mode needs it. Web and JavaScript entry bundles do not eagerly
   include this compiler.
3. **React runner** is a dedicated sandboxed iframe document bundled with the
   pinned project versions of React and ReactDOM.

The implementation will use a local `@babel/standalone` dependency loaded by
dynamic import. It transforms JSX and ES modules to executable module
factories. The compiler output is a module registry keyed by normalized virtual
paths. Bare `react` and `react-dom/client` requests resolve to the runner's
bundled runtime; relative requests resolve through the validated registry.

The parent sends a run descriptor containing:

- identity and authorization token;
- compiled module factories;
- entry module path;
- combined CSS;
- source-position metadata.

The React runner creates `<div id="root"></div>`, executes the entry module,
captures console output and errors, and sends protocol events back to the
parent. Each run uses a fresh runner generation so stale effects, timers, and
event handlers cannot affect the next run.

## Auto-run and manual run

React mode shares the existing auto-run setting. When enabled, changes to a
React source file debounce for 600 ms before compilation. File-system
operations also schedule a run. Manual Run cancels a pending auto-run and starts
immediately.

A compile failure preserves the last successful Preview, Console, and runtime
diagnostics while adding the current compile diagnostics. The next successful
run replaces the runner and clears diagnostics belonging to the older run.

## Diagnostics and error handling

The Errors panel can contain:

- invalid or duplicate virtual paths;
- missing `src/main.jsx`;
- unresolved relative imports;
- imports that escape the project root;
- unsupported package imports;
- unsupported dynamic imports;
- circular CSS imports;
- JavaScript or JSX syntax errors;
- malformed module exports;
- React render errors;
- event-handler, effect, promise, and other runtime errors.

Diagnostics include a source file whenever one is known and line/column/range
information whenever compilation or runtime mapping provides it. Repeated
equivalent diagnostics continue to use the existing deduplication and count
behavior. Messages and known explanations use the selected interface language;
the original error text remains available.

The app-level error boundary remains separate. A React project failure must not
replace or crash the Playground interface.

## Persistence and migration

The saved project schema gains:

- a third workspace mode, `react`;
- the complete React project model;
- React-specific panel dimensions and editor state.

Existing Web/JavaScript projects load without migration errors. Missing React
data receives the starter project lazily when React mode is first opened.
Loading validates every persisted file entry and UI path. Invalid individual UI
paths are normalized; structurally invalid React project data is replaced with
the starter React project and produces the existing localized recovery notice.

Saving remains debounced in `localStorage`. Source content, tree structure,
open/active files, expanded folders, workspace mode, and dimensions survive a
reload. Download/export is intentionally deferred.

## Security boundaries

- The React runner uses a sandboxed iframe without `allow-same-origin`.
- User modules cannot access the Playground application's DOM or storage.
- Run events must match the active run identity and token.
- Module imports are resolved only from the validated virtual graph and the two
  supported runtime packages.
- User-provided strings are never interpolated into the runner bootstrap HTML.
- Each run uses a fresh iframe generation and ignores stale events.
- Existing serialization limits and error normalization apply to React console
  payloads.

## Testing strategy

### Unit tests

- path normalization and validation;
- create, rename, and delete operations, including subtree updates;
- active/open/expanded path repair;
- project persistence and legacy migration;
- relative module resolution and extension/index fallback;
- package allowlist and root-escape rejection;
- dependency graph ordering, cycles, and CSS collection;
- JSX/module compilation and source-position metadata;
- lazy compiler caching and retry after load failure.

### Component tests

- hybrid mode switcher and settings popover accessibility;
- file-tree keyboard navigation and inline validation;
- open-file tabs and editor-language selection;
- desktop resizers and mobile Files drawer;
- React mode hides Result and Web/JS keep it.

### Integration tests

- switching among Web, JS, and React preserves independent code and dimensions;
- starter counter compiles and mounts;
- named imports, namespace imports, and `export default` execute;
- component-to-component and CSS imports resolve;
- console and runtime errors arrive from the isolated runner;
- clicking a diagnostic opens and focuses the correct file;
- auto-run debounce, manual-run cancellation, and last-successful Preview rules;
- reset affects only the active workspace.

### Browser acceptance

- create a folder and component, import it, and see it in Preview;
- rename and delete files and receive actionable import diagnostics;
- interact with the `useState` counter;
- verify Console and Errors tabs;
- reload and confirm tree, code, mode, tabs, and dimensions persist;
- verify responsive Files drawer below the mobile breakpoint;
- verify no application console errors;
- verify the production build at the GitHub Pages base path.

## Delivery sequence

Implementation is intentionally split into sequential milestones:

1. saved React project model and file-system operations;
2. hybrid header and React workspace shell;
3. file explorer, tabs, and editor integration;
4. relative resolver and lazy JSX compiler;
5. isolated React runner and output protocol;
6. diagnostics, formatting, auto-run, and responsive behavior;
7. full verification, documentation, push to `main`, and GitHub Pages deploy.

Each milestone must preserve passing existing tests and receive a focused review
before the next milestone begins.
