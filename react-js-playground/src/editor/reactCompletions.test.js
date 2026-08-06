import { CompletionContext } from '@codemirror/autocomplete'
import { javascript } from '@codemirror/lang-javascript'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { reactCompletionSource } from './reactCompletions.js'

function complete(source) {
  const state = EditorState.create({
    doc: source,
    extensions: [javascript({ jsx: true })],
  })

  return reactCompletionSource(
    new CompletionContext(state, state.doc.length, true),
  )
}

describe('reactCompletionSource', () => {
  it('suggests React hooks, components, and client APIs', () => {
    const result = complete('useSt')

    expect(result).toMatchObject({ from: 0 })
    expect(result?.options).toEqual(expect.arrayContaining([
      { label: 'useState', type: 'function', detail: 'React Hook' },
      { label: 'useEffect', type: 'function', detail: 'React Hook' },
      { label: 'StrictMode', type: 'class', detail: 'React component' },
      { label: 'createRoot', type: 'function', detail: 'react-dom/client' },
    ]))
  })
})
