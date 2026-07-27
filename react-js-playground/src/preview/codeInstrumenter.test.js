import { describe, expect, it } from 'vitest'
import {
  instrumentJavaScript,
  mapGeneratedPosition,
} from './codeInstrumenter.js'

describe('instrumentJavaScript', () => {
  it('returns the final expression', () => {
    const result = instrumentJavaScript('const x = 2\nx + 3', '__guard')
    expect(result.syntaxDiagnostics).toEqual([])
    expect(result.code).toContain('return (x + 3)')
  })

  it('preserves loop guards nested inside the final expression', () => {
    const result = instrumentJavaScript(
      '(() => { while (true) {} })()',
      '__guard',
    )

    expect(result.syntaxDiagnostics).toEqual([])
    expect(result.code).toContain('return (')
    expect(result.code).toContain('__guard()')
    expect(result.code).not.toContain('__PLAYGROUND_TIMEOUT__')
    expect(result.code).not.toContain('throw new Error')
  })

  it.each([
    'for (;;) {}',
    'for (const value of values) {}',
    'for (const key in object) {}',
    'while (true) {}',
    'do {} while (true)',
  ])('adds a guard to %s', (source) => {
    const result = instrumentJavaScript(source, '__guard')
    expect(result.code).toContain('__guard()')
  })

  it('turns a parse failure into a positioned diagnostic', () => {
    const result = instrumentJavaScript('const =', '__guard')
    expect(result.code).toBe('')
    expect(result.syntaxDiagnostics[0]).toEqual(expect.objectContaining({
      source: 'javascript',
      severity: 'error',
      line: 1,
    }))
  })

  it('maps positions after an injected same-line loop guard back to user source', () => {
    const source = 'let i = 0; while (i++ < 1) { user() }'
    const result = instrumentJavaScript(source, '__guard')
    const generatedColumn = result.code.indexOf('user') + 1

    expect(generatedColumn).toBeGreaterThan(source.indexOf('user') + 1)
    expect(mapGeneratedPosition(
      result.positionMap,
      1,
      generatedColumn,
    )).toEqual({
      line: 1,
      column: source.indexOf('user') + 1,
    })
  })

  it('maps a final-expression stack location before the inserted return prefix', () => {
    const result = instrumentJavaScript('user()', '__guard')

    expect(mapGeneratedPosition(result.positionMap, 1, 1))
      .toEqual({ line: 1, column: 1 })
  })
})
