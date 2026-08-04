import { CompletionContext } from '@codemirror/autocomplete'
import { EditorState } from '@codemirror/state'
import { describe, expect, it, vi } from 'vitest'
import { editorExtensions, isValidDiagnosticRange } from './editorExtensions.js'

function completionLabels(source) {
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
  const state = EditorState.create({
    doc: source,
    extensions: editorExtensions(
      'javascript',
      callbacksRef,
      { current: false },
    ),
  })
  const context = new CompletionContext(state, state.doc.length, true)

  return Promise.all(
    state.languageDataAt('autocomplete', state.doc.length)
      .map((completionSource) => completionSource(context)),
  ).then((results) => results.flatMap((result) =>
    result?.options.map(({ label }) => label) ?? []))
}

describe('editorExtensions', () => {
  it('wires JavaScript member completions into the editor language data', async () => {
    await expect(completionLabels('const array = []\narray.leng'))
      .resolves.toContain('length')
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
