import { describe, expect, it } from 'vitest'
import { dedupeDiagnostics, normalizeDiagnostic } from './diagnostics.js'

describe('diagnostics', () => {
  it('localizes known ReferenceErrors while preserving the original', () => {
    const item = normalizeDiagnostic({
      source: 'javascript',
      severity: 'error',
      message: 'ReferenceError: user is not defined',
      line: 4,
      column: 8,
    }, 'ru')
    expect(item.explanation).toBe('Имя “user” не определено')
    expect(item.message).toBe('ReferenceError: user is not defined')
  })

  it('localizes a structured timeout without exposing the internal marker', () => {
    const item = normalizeDiagnostic({
      code: 'runtime.timeout',
      source: 'javascript',
      severity: 'error',
      message: 'Execution timed out',
    }, 'ru')

    expect(item.explanation).toBe(
      'Выполнение остановлено: возможно, в коде бесконечный цикл',
    )
    expect(item.message).toBe('Execution timed out')
    expect(JSON.stringify(item)).not.toContain('__PLAYGROUND_TIMEOUT__')
  })

  it('does not treat a browser error message as a timeout without its code', () => {
    const item = normalizeDiagnostic({
      source: 'javascript',
      severity: 'error',
      message: 'Error: __PLAYGROUND_TIMEOUT__',
    }, 'en')

    expect(item.explanation).toBe('Code execution error')
    expect(item.message).toBe('Error: __PLAYGROUND_TIMEOUT__')
  })

  it('deduplicates by normalized message and location', () => {
    const repeated = {
      source: 'runtime',
      severity: 'error',
      message: 'TypeError: value is not a function',
      line: 2,
      column: 4,
      runId: 'run-1',
    }
    expect(dedupeDiagnostics([repeated, repeated, repeated], 'en'))
      .toEqual([expect.objectContaining({ count: 3 })])
  })

  it('does not merge different locations', () => {
    const base = { source: 'css', severity: 'error', message: 'Unexpected token' }
    expect(dedupeDiagnostics([
      { ...base, line: 1, column: 1 },
      { ...base, line: 2, column: 1 },
    ], 'en')).toHaveLength(2)
  })
})
