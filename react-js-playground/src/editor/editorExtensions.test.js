import { describe, expect, it } from 'vitest'
import { isValidDiagnosticRange } from './editorExtensions.js'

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
