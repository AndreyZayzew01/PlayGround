import { CompletionContext } from '@codemirror/autocomplete'
import { javascript } from '@codemirror/lang-javascript'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { javascriptMemberCompletionSource } from './javascriptCompletions.js'

function complete(source) {
  const state = EditorState.create({
    doc: source,
    extensions: [javascript()],
  })

  return javascriptMemberCompletionSource(
    new CompletionContext(state, state.doc.length, true),
  )
}

describe('javascriptMemberCompletionSource', () => {
  it.each([
    ['const array = [1, 2]\narray.leng', 'length'],
    ["const text = 'hello'\ntext.toUpper", 'toUpperCase'],
    ['const values = new Set()\nvalues.has', 'has'],
    ['Math.flo', 'floor'],
    ['unknown.leng', 'length'],
  ])('suggests %s member', (source, expected) => {
    const result = complete(source)

    expect(result.options.map(({ label }) => label)).toContain(expected)
    expect(source.slice(result.from)).toBe(source.split('.').at(-1))
  })

  it('returns null without member access', () => {
    expect(complete('const array = []')).toBeNull()
  })
})
