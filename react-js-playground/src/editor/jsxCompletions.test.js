import { CompletionContext } from '@codemirror/autocomplete'
import { javascript } from '@codemirror/lang-javascript'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { afterEach, describe, expect, it } from 'vitest'
import { jsxCompletionSource } from './jsxCompletions.js'

const views = []

afterEach(() => {
  while (views.length) views.pop().destroy()
})

function completionResult(source) {
  const state = EditorState.create({
    doc: source,
    extensions: [javascript({ jsx: true })],
  })

  return jsxCompletionSource(
    new CompletionContext(state, state.doc.length, true),
    'ru',
  )
}

function labels(source) {
  return completionResult(source)?.options.map(({ label }) => label) ?? []
}

function applyCompletion(source, label) {
  const state = EditorState.create({
    doc: source,
    selection: { anchor: source.length },
    extensions: [javascript({ jsx: true })],
  })
  const view = new EditorView({ state, parent: document.body })
  views.push(view)
  const result = jsxCompletionSource(
    new CompletionContext(view.state, source.length, true),
    'ru',
  )
  const completion = result.options.find((option) => option.label === label)

  completion.apply(view, completion, result.from, source.length)

  return {
    doc: view.state.doc.toString(),
    anchor: view.state.selection.main.anchor,
  }
}

describe('jsxCompletionSource', () => {
  it('suggests tags, tag attributes, and fixed attribute values', () => {
    expect(labels('export default () => <inp')).toContain('input')
    expect(labels('export default () => <input pla')).toContain('placeholder')
    expect(labels('export default () => <input type="em')).toContain('email')
  })

  it('does not repeat an existing attribute', () => {
    expect(labels('export default () => <input type="text" type')).not.toContain('type')
  })

  it('does not leak JSX tags into JavaScript member completion', () => {
    expect(labels('const array = []; array.leng')).not.toContain('input')
  })

  it.each([
    ['export default () => <di', 'div', 'export default () => <div></div>', 26],
    ['export default () => <inp', 'input', 'export default () => <input />', 28],
    ['export default () => <div classN', 'className', 'export default () => <div className=""', 37],
    ['export default () => <input type="em', 'email', 'export default () => <input type="email"', 40],
  ])('applies %s as a smart JSX completion', (source, label, doc, anchor) => {
    expect(applyCompletion(source, label)).toEqual({ doc, anchor })
  })
})
