import { CompletionContext } from '@codemirror/autocomplete'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { describe, expect, it, vi } from 'vitest'
import {
  collectSyntaxDiagnostics,
  editorThemeExtension,
  editorExtensions,
  isValidDiagnosticRange,
} from './editorExtensions.js'

function editorState(language, source) {
  const callbacksRef = {
    current: {
      diagnostics: [],
      interfaceLanguage: 'en',
      onBlur: vi.fn(),
      onChange: vi.fn(),
      onDiagnosticsChange: vi.fn(),
      onFormat: vi.fn(),
      onRun: vi.fn(),
    },
  }
  const extensions = editorExtensions(
    language,
    callbacksRef,
    { current: false },
  )

  expect(extensions).not.toContain(undefined)

  return EditorState.create({
    doc: source,
    extensions,
  })
}

function completionLabels(language, source) {
  const state = editorState(language, source)
  const context = new CompletionContext(state, state.doc.length, true)

  return Promise.all(
    state.languageDataAt('autocomplete', state.doc.length)
      .map((completionSource) => completionSource(context)),
  ).then((results) => results.flatMap((result) =>
    result?.options.map(({ label }) => label) ?? []))
}

describe('editorExtensions', () => {
  it.each(['light', 'dark'])('creates a %s editor theme', (theme) => {
    const state = EditorState.create({
      extensions: [editorThemeExtension(theme)],
    })

    expect(state.facet(EditorView.darkTheme)).toBe(theme === 'dark')
  })

  it('wires JavaScript member completions into the editor language data', async () => {
    await expect(completionLabels('javascript', 'const array = []\narray.leng'))
      .resolves.toContain('length')
  })

  it('parses JSX documents without syntax diagnostics', () => {
    const state = editorState('jsx', 'export default () => <main />')

    expect(collectSyntaxDiagnostics(state, 'src/App.jsx')).toEqual([])
  })

  it('combines React and JavaScript member completions for JSX', async () => {
    await expect(completionLabels('jsx', 'const array = []\narray.leng'))
      .resolves.toEqual(expect.arrayContaining(['length', 'useState']))
  })

  it('provides contextual JSX tag and value completions', async () => {
    await expect(completionLabels('jsx', 'export default () => <inp'))
      .resolves.toContain('input')
    await expect(completionLabels('jsx', 'export default () => <input type="em'))
      .resolves.toContain('email')
  })

  it('does not provide JSX tags in the JavaScript editor', async () => {
    await expect(completionLabels('javascript', 'const value = "<inp"'))
      .resolves.not.toContain('input')
  })
})

describe('isValidDiagnosticRange', () => {
  const documentLength = 12

  it.each([
    ['null offsets', { from: null, to: null }],
    ['unpositioned diagnostics', {}],
    ['negative offsets', { from: -1, to: 2 }],
    ['inverted offsets', { from: 8, to: 3 }],
    ['offsets beyond the document', { from: 3, to: 13 }],
  ])('rejects %s', (_, diagnostic) => {
    expect(isValidDiagnosticRange(diagnostic, documentLength)).toBe(false)
  })

  it('accepts an in-document integer range', () => {
    expect(isValidDiagnosticRange({ from: 3, to: 12 }, documentLength)).toBe(true)
  })
})
