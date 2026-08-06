# JS Playground

Browser playground with three independent workspaces: Web, JavaScript, and React.
The interface is available in Russian and English.

## Workspace modes

- **Web** — edit HTML, CSS, and JavaScript together. The Preview, Console,
  Errors, and Result panels are available.
- **JS** — focuses on one JavaScript editor and Console/Errors/Result. Preview
  is kept running in the background so console messages continue to work.
- **React** — edits a small virtual React project with a Files explorer, tabs,
  Preview, Console, and Errors. React mode deliberately has no Result tab.

Switching modes does not discard Web/JS source code or React project files.
On the first switch to React, the playground creates a starter project with
`src/main.jsx`, `src/App.jsx`, `src/components/Counter.jsx`, and
`src/styles.css`.

## React projects

The React explorer supports files with the following extensions:

- `.js`
- `.jsx`
- `.css`

React source may use relative imports between those files, plus the built-in
packages `react` and `react-dom/client`. JSX is compiled locally in the
browser. CSS imports are collected into the isolated preview.

The Preview uses a separate `react-runner.html` page in a sandboxed iframe. The
runner receives compiled module data via `postMessage`; it cannot access the
parent page DOM or its storage.

On screens below 900 px, use the **Files** button to open the temporary drawer.
Press `Escape` to close it. Selecting a file closes the drawer and moves focus
to that file's editor.

## Shortcuts and formatting

- `Ctrl+Enter` or `Cmd+Enter` — run the active workspace.
- `Ctrl+Shift+F` or `Cmd+Shift+F` — format the active editor.
- `Tab` / `Shift+Tab` — indent or outdent selected editor lines.
- Arrow keys, `Home`, and `End` operate the accessible mode, file, output, and
  resize controls where applicable.

**Format all** formats all Web/JS editors, or every supported React source file
in React mode. A file that Prettier cannot parse is left unchanged.

## Persistence

The current project is saved to browser `localStorage` after a 300 ms debounce
under `html-css-js-playground:v1`. The persisted model includes the selected
mode, shared settings, Web/JS source and dimensions, and the React file tree,
open tabs, expanded folders, active file, and React dimensions. There is no
account sync or server-side storage.

## First-version limitations

React projects are intentionally limited to a local virtual file system and
relative imports. This first version does not provide npm installation,
arbitrary packages, a router, TypeScript, downloads, a terminal, or project
sharing. Dynamic `import()`, imports outside the project root, unsupported
extensions, and circular CSS imports are reported as diagnostics.

Web mode removes `<script>` tags and inline event handlers from HTML before
previewing. The sandbox reduces access to the application, but it is not a
security boundary for untrusted production code.

## Development

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Useful commands:

```bash
npm test
npm run lint
npm run build
npm run preview
```

## GitHub Pages

Build for this repository's Pages path with:

```bash
npm run build -- --base=/PlayGround/
```

Vite applies that base path to both the application and `react-runner.html`.
The React preview therefore loads the runner from `/PlayGround/react-runner.html`
when deployed at:

<https://andreyzayzew01.github.io/PlayGround/>
