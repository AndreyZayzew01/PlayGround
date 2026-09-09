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

  it('explains a missing React hook import and suggests the exact fix', () => {
    const item = normalizeDiagnostic({
      source: 'src/App.jsx',
      severity: 'error',
      message: 'ReferenceError: useRef is not defined',
      line: 4,
      column: 3,
    }, 'ru')

    expect(item.explanation).toBe('Хук «useRef» используется без импорта из React')
    expect(item.suggestion).toBe("Добавьте: import { useRef } from 'react'")
    expect(item.message).toBe('ReferenceError: useRef is not defined')
  })

  it.each([
    [
      "Cannot read properties of undefined (reading 'map')",
      'Code tries to read a property from null or undefined',
      'Check that the value exists before reading its properties or calling its methods',
    ],
    [
      'Maximum update depth exceeded',
      'The component updates state in a loop',
      'Do not call a state setter during render; also check useEffect dependencies',
    ],
    [
      'Element type is invalid: expected a string but got: undefined',
      'React received an undefined component',
      'Check the component import path and whether it uses a default or named export',
    ],
    [
      'Objects are not valid as a React child',
      'A plain object cannot be rendered directly in JSX',
      'Render a specific property or convert the object to a string or list of elements',
    ],
    [
      'Invalid hook call. Hooks can only be called inside of the body of a function component.',
      'A React hook was called in an unsupported place',
      'Call hooks only at the top level of a function component or custom hook',
    ],
  ])('provides detailed React runtime guidance for %s', (
    message,
    explanation,
    suggestion,
  ) => {
    const item = normalizeDiagnostic({
      code: 'react.runnerFailure',
      source: 'src/App.jsx',
      message,
    }, 'en')

    expect(item.explanation).toBe(explanation)
    expect(item.suggestion).toBe(suggestion)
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

  it.each([
    ['html.unsafeElement', { name: 'iframe' }, 'Remove the unsafe <iframe> element from HTML'],
    ['html.unsafeAttribute', { name: 'srcdoc' }, 'Remove the unsafe srcdoc attribute from HTML'],
    ['html.unsafeUrl', { name: 'href' }, 'Use a safe URL in the href attribute'],
  ])('localizes the %s sanitizer warning', (code, variables, explanation) => {
    const english = normalizeDiagnostic({
      source: 'html',
      severity: 'warning',
      code,
      variables,
      message: 'Sanitized HTML',
    }, 'en')
    const russian = normalizeDiagnostic({
      source: 'html',
      severity: 'warning',
      code,
      variables,
      message: 'Sanitized HTML',
    }, 'ru')

    expect(english.explanation).toBe(explanation)
    expect(russian.explanation).not.toBe(english.explanation)
    expect(russian.explanation).not.toBe('Ошибка выполнения кода')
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

  it.each([
    ['react.missingEntry', 'React project entry file was not found'],
    ['react.missingModule', 'Import not found'],
    ['react.rootEscape', 'Import escapes the project root'],
    ['react.unsupportedPackage', 'Package is not supported'],
    ['react.dynamicImport', 'Dynamic import is not supported'],
    ['react.circularCss', 'Circular CSS import detected'],
    ['react.syntax', 'Could not compile the React project'],
    ['react.runnerFailure', 'Could not run the React project'],
  ])('localizes %s without replacing the original message', (code, explanation) => {
    const item = normalizeDiagnostic({
      code,
      source: 'src/App.jsx',
      message: 'Original compiler message',
    }, 'en')

    expect(item.explanation).toBe(explanation)
    expect(item.message).toBe('Original compiler message')
  })
})
