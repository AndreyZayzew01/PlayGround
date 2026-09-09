import { describe, expect, it } from 'vitest'
import { createDefaultReactProject } from './reactProjectModel.js'
import { createReactRuntimeDiagnostic } from './reactRuntimeDiagnostic.js'

describe('createReactRuntimeDiagnostic', () => {
  it('locates an undefined React hook in the component source', () => {
    const project = createDefaultReactProject()
    project.activeFile = 'src/App.jsx'
    project.files['src/App.jsx'].content = `export default function App() {
  useRef(() => {})
  return <h1>Start</h1>
}`

    const result = createReactRuntimeDiagnostic({
      type: 'runtime-error',
      message: 'useRef is not defined',
      source: 'src/main.jsx',
      stack: 'ReferenceError: useRef is not defined\n    at App (src/App.jsx:7:3)',
    }, project)

    expect(result).toMatchObject({
      source: 'src/App.jsx',
      line: 2,
      column: 3,
      from: 34,
      to: 40,
    })
  })

  it('uses a stack location for a generic component error', () => {
    const project = createDefaultReactProject()
    const result = createReactRuntimeDiagnostic({
      type: 'runtime-error',
      message: 'Cannot read properties of null',
      source: 'src/main.jsx',
      stack: 'TypeError: Cannot read properties of null\n    at Counter (src/components/Counter.jsx:5:9)',
    }, project)

    expect(result).toMatchObject({
      source: 'src/components/Counter.jsx',
      line: 5,
      column: 9,
    })
  })
})
