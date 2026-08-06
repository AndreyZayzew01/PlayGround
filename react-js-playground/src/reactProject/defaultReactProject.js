export const REACT_ENTRY_PATH = 'src/main.jsx'
export const DEFAULT_REACT_EXPLORER_WIDTH = 22
export const DEFAULT_REACT_SPLIT_RATIO = 58
export const DEFAULT_REACT_PREVIEW_WIDTH = 65

const STARTER_MAIN = `import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
`

const STARTER_APP = `import Counter from './components/Counter.jsx'

export default function App() {
  return (
    <main className="app">
      <h1>React Playground</h1>
      <Counter />
    </main>
  )
}
`

const STARTER_COUNTER = `import { useState } from 'react'

export default function Counter() {
  const [count, setCount] = useState(0)

  return (
    <button type="button" onClick={() => setCount((value) => value + 1)}>
      Counter: {count}
    </button>
  )
}
`

const STARTER_CSS = `.app {
  display: grid;
  place-items: center;
  gap: 1rem;
  min-height: 100vh;
  font-family: system-ui, sans-serif;
}
`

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
