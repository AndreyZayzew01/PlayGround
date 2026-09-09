import {
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_REACT,
  WORKSPACE_MODE_WEB,
} from '../project/workspaceMode.js'
import {
  createProjectManifest,
  PROJECT_MANIFEST_FILE,
} from '../projectTransfer/projectManifest.js'

const REACT_PACKAGE = {
  name: 'playground-react-project',
  private: true,
  version: '0.0.0',
  type: 'module',
  scripts: {
    dev: 'vite',
    build: 'vite build',
    preview: 'vite preview',
  },
  dependencies: {
    react: '^19.2.0',
    'react-dom': '^19.2.0',
  },
  devDependencies: {
    '@vitejs/plugin-react': '^5.1.1',
    vite: '^7.2.4',
  },
}

const REACT_INDEX = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>React Playground</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`

const VITE_CONFIG = `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
})
`

function buildHtmlDocument({ body = '', includeStyles = false }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Playground Project</title>${includeStyles ? '\n    <link rel="stylesheet" href="./styles.css" />' : ''}
  </head>
  <body>
${body}
    <script src="./script.js"></script>
  </body>
</html>
`
}

function buildReactFiles(reactProject) {
  if (!reactProject?.files) {
    throw new Error('React project is missing')
  }

  const sourceFiles = Object.fromEntries(
    Object.entries(reactProject.files)
      .filter(([, node]) => node?.type === 'file')
      .map(([path, node]) => [path, node.content]),
  )

  return {
    ...sourceFiles,
    [PROJECT_MANIFEST_FILE]: createProjectManifest(WORKSPACE_MODE_REACT),
    'index.html': REACT_INDEX,
    'package.json': `${JSON.stringify(REACT_PACKAGE, null, 2)}\n`,
    'vite.config.js': VITE_CONFIG,
  }
}

export function buildProjectExportFiles(project, workspaceMode) {
  switch (workspaceMode) {
    case WORKSPACE_MODE_WEB:
      return {
        [PROJECT_MANIFEST_FILE]: createProjectManifest(WORKSPACE_MODE_WEB),
        'index.html': buildHtmlDocument({
          body: project.html,
          includeStyles: true,
        }),
        'styles.css': project.css,
        'script.js': project.javascript,
      }
    case WORKSPACE_MODE_JAVASCRIPT:
      return {
        [PROJECT_MANIFEST_FILE]: createProjectManifest(WORKSPACE_MODE_JAVASCRIPT),
        'index.html': buildHtmlDocument({}),
        'script.js': project.javascript,
      }
    case WORKSPACE_MODE_REACT:
      return buildReactFiles(project.reactProject)
    default:
      throw new Error(`Unsupported workspace mode: ${workspaceMode}`)
  }
}

export function getProjectArchiveName(workspaceMode) {
  const names = {
    [WORKSPACE_MODE_WEB]: 'playground-web.zip',
    [WORKSPACE_MODE_JAVASCRIPT]: 'playground-js.zip',
    [WORKSPACE_MODE_REACT]: 'playground-react.zip',
  }

  if (!names[workspaceMode]) {
    throw new Error(`Unsupported workspace mode: ${workspaceMode}`)
  }
  return names[workspaceMode]
}
