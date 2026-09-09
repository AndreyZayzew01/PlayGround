import { javascript } from '@codemirror/lang-javascript'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { analyzeJsxCompletionContext } from './jsxCompletionContext.js'

function analyze(sourceWithCursor) {
  const position = sourceWithCursor.indexOf('|')
  const source = sourceWithCursor.replace('|', '')
  const state = EditorState.create({
    doc: source,
    extensions: [javascript({ jsx: true })],
  })

  return analyzeJsxCompletionContext(state, position)
}

describe('analyzeJsxCompletionContext', () => {
  it('detects a JSX tag name', () => {
    expect(analyze('export default () => <inp|')).toMatchObject({
      kind: 'tag',
      prefix: 'inp',
      tagName: null,
    })
  })

  it('detects an attribute name and its tag', () => {
    expect(analyze('export default () => <input pla|')).toMatchObject({
      kind: 'attribute',
      prefix: 'pla',
      tagName: 'input',
    })
  })

  it('supports multiline tags and reports attributes already in use', () => {
    expect(analyze('export default () => <input\n type="email"\n pla|')).toMatchObject({
      kind: 'attribute',
      prefix: 'pla',
      tagName: 'input',
      existingAttributes: ['type'],
    })
  })

  it('detects an attribute value inside quotes', () => {
    expect(analyze('export default () => <input type="em|')).toMatchObject({
      kind: 'value',
      prefix: 'em',
      tagName: 'input',
      attributeName: 'type',
    })
  })

  it.each([
    'const value = "<inp|"',
    'export default () => <>plain text|</>',
    'export default () => </di|',
  ])('ignores non-completable context: %s', (source) => {
    expect(analyze(source)).toBeNull()
  })
})
