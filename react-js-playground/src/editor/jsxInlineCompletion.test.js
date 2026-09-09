import {
  autocompletion,
  closeCompletion,
  completionStatus,
  startCompletion,
} from '@codemirror/autocomplete'
import { javascript } from '@codemirror/lang-javascript'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { waitFor } from '@testing-library/dom'
import { afterEach, describe, expect, it } from 'vitest'
import { jsxCompletionSource } from './jsxCompletions.js'
import { jsxInlineCompletionExtension } from './jsxInlineCompletion.js'

let view
let parent

afterEach(() => {
  view?.destroy()
  parent?.remove()
  view = null
  parent = null
})

function createView(source) {
  parent = document.createElement('div')
  document.body.append(parent)
  view = new EditorView({
    parent,
    state: EditorState.create({
      doc: source,
      selection: { anchor: source.length },
      extensions: [
        javascript({ jsx: true }),
        autocompletion({
          override: [(context) => jsxCompletionSource(context, 'ru')],
          interactionDelay: 0,
        }),
        jsxInlineCompletionExtension,
      ],
    }),
  })
  view.focus()
  startCompletion(view)
}

describe('jsxInlineCompletionExtension', () => {
  it('shows the selected JSX completion suffix in the editor', async () => {
    createView('export default () => <inp')

    await waitFor(() => {
      expect(completionStatus(view.state)).toBe('active')
      expect(parent.querySelector('.cm-jsx-inline-completion'))
        .toHaveTextContent('ut />')
    })
  })

  it('hides the suffix when completion closes or the editor loses focus', async () => {
    createView('export default () => <inp')

    await waitFor(() => {
      expect(parent.querySelector('.cm-jsx-inline-completion')).toBeInTheDocument()
    })

    closeCompletion(view)
    expect(parent.querySelector('.cm-jsx-inline-completion')).not.toBeInTheDocument()

    startCompletion(view)
    await waitFor(() => {
      expect(parent.querySelector('.cm-jsx-inline-completion')).toBeInTheDocument()
    })
    view.contentDOM.blur()
    await waitFor(() => {
      expect(parent.querySelector('.cm-jsx-inline-completion')).not.toBeInTheDocument()
    })
  })
})
