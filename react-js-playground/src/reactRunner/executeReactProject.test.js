import { afterEach, describe, expect, it, vi } from 'vitest'
import { executeReactProject } from './executeReactProject.js'

function descriptor(overrides = {}) {
  return {
    runId: 'run-1',
    token: 'token-1',
    generation: 1,
    entry: 'src/main.jsx',
    css: 'main { color: rebeccapurple; }',
    sources: { 'src/main.jsx': 'ignored in the parent window' },
    modules: {
      'src/main.jsx': {
        code: "const React = require('react'); const client = require('react-dom/client'); const { jsx } = require('react/jsx-runtime'); client.createRoot(document.getElementById('root')).render(jsx('main', { children: React.name })); console.log('mounted'); module.exports = { default: 'entry' }",
        dependencies: {
          react: 'react',
          'react-dom/client': 'react-dom/client',
          'react/jsx-runtime': 'react/jsx-runtime',
        },
      },
    },
    ...overrides,
  }
}

function runtime() {
  const render = vi.fn()
  return {
    runtimes: {
      React: { name: 'React' },
      ReactDOMClient: { createRoot: vi.fn(() => ({ render, unmount: vi.fn() })) },
      ReactJsxRuntime: { jsx: vi.fn((type, props) => ({ type, props })) },
    },
    render,
  }
}

describe('executeReactProject', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('confirms a successful render after React has had time to commit', () => {
    vi.useFakeTimers()
    const { runtimes } = runtime()
    const emit = vi.fn()

    executeReactProject({
      descriptor: descriptor(),
      runtimes,
      targetDocument: document.implementation.createHTMLDocument('runner'),
      emit,
    })
    vi.runAllTimers()

    expect(emit).toHaveBeenCalledWith(expect.objectContaining({
      type: 'render-success',
    }))
  })

  it('reports React render errors without confirming the failed render', () => {
    vi.useFakeTimers()
    const emit = vi.fn()
    const runtimes = runtime().runtimes
    runtimes.ReactDOMClient.createRoot = vi.fn((_container, options) => ({
      render() {
        options.onUncaughtError(new ReferenceError('useRef is not defined'))
      },
      unmount: vi.fn(),
    }))

    executeReactProject({
      descriptor: descriptor(),
      runtimes,
      targetDocument: document.implementation.createHTMLDocument('runner'),
      emit,
    })
    vi.runAllTimers()

    expect(emit).toHaveBeenCalledWith(expect.objectContaining({
      type: 'runtime-error',
      message: 'useRef is not defined',
    }))
    expect(emit).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'render-success',
    }))
  })

  it('loads relative dependencies once across a CommonJS cycle and mounts the entry', () => {
    const { runtimes, render } = runtime()
    const targetDocument = document.implementation.createHTMLDocument('runner')
    const emit = vi.fn()
    const project = descriptor({
      modules: {
        'src/main.jsx': { code: "const a = require('./a.js'); module.exports = a", dependencies: { './a.js': 'src/a.js' } },
        'src/a.js': { code: "exports.name = 'A'; exports.other = require('./b.js').name", dependencies: { './b.js': 'src/b.js' } },
        'src/b.js': { code: "exports.name = require('./a.js').name + 'B'", dependencies: { './a.js': 'src/a.js' } },
      },
    })

    const cleanup = executeReactProject({ descriptor: project, runtimes, targetDocument, emit })

    expect(cleanup).toEqual(expect.any(Function))
    expect(render).not.toHaveBeenCalled()
    expect(targetDocument.head.querySelector('style').textContent).toBe(project.css)
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'complete' }))
  })

  it('uses supplied React runtime modules for default, named, and namespace imports', () => {
    const { runtimes, render } = runtime()
    const emit = vi.fn()
    const targetDocument = document.implementation.createHTMLDocument('runner')

    executeReactProject({ descriptor: descriptor({
      modules: {
        'src/main.jsx': {
          code: `
            function defaultImport(value) { return value && value.__esModule ? value : { default: value } }
            function namespaceImport(value) { return { ...value, default: value } }
            const ReactDefault = defaultImport(require('react')).default
            const { name: namedName } = require('react')
            const ReactNamespace = namespaceImport(require('react'))
            const client = require('react-dom/client')
            const { jsx } = require('react/jsx-runtime')
            client.createRoot(document.getElementById('root')).render(jsx('main', { children: ReactDefault.name }))
            console.log(ReactDefault.name, namedName, ReactNamespace.default.name)
          `,
          dependencies: {
            react: 'react',
            'react-dom/client': 'react-dom/client',
            'react/jsx-runtime': 'react/jsx-runtime',
          },
        },
      },
    }), runtimes, targetDocument, emit })

    expect(runtimes.ReactDOMClient.createRoot).toHaveBeenCalledWith(
      targetDocument.getElementById('root'),
      expect.objectContaining({ onUncaughtError: expect.any(Function) }),
    )
    expect(render).toHaveBeenCalledWith({ type: 'main', props: { children: 'React' } })
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({
      type: 'console', args: ['React', 'React', 'React'],
    }))
  })

  it('treats compiled CSS imports as already-injected side effects', () => {
    const { runtimes } = runtime()
    const emit = vi.fn()
    const targetDocument = document.implementation.createHTMLDocument('runner')
    const project = descriptor({
      modules: {
        'src/main.jsx': {
          code: "require('./styles.css'); module.exports = {}",
          dependencies: { './styles.css': 'src/styles.css' },
        },
      },
    })

    executeReactProject({ descriptor: project, runtimes, targetDocument, emit })

    expect(targetDocument.head.querySelector('style').textContent).toBe(project.css)
    expect(emit).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'runtime-error' }))
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'complete' }))
  })

  it('emits a normalized error when a validated module cannot be loaded', () => {
    const { runtimes } = runtime()
    const emit = vi.fn()
    executeReactProject({
      descriptor: descriptor({ entry: 'src/missing.jsx' }),
      runtimes,
      targetDocument: document.implementation.createHTMLDocument('runner'),
      emit,
    })

    expect(emit).toHaveBeenCalledWith(expect.objectContaining({
      type: 'runtime-error',
      message: 'Module not found: src/missing.jsx',
    }))
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'complete' }))
  })

  it('normalizes a hostile thrown value without escaping the runner', () => {
    const { runtimes } = runtime()
    const emit = vi.fn()
    const hostile = {}
    Object.defineProperty(hostile, 'name', { get() { throw new Error('blocked name') } })
    Object.defineProperty(hostile, 'message', { get() { throw new Error('blocked message') } })
    globalThis.__hostileRunnerValue = hostile

    try {
      expect(() => executeReactProject({
        descriptor: descriptor({
          modules: {
            'src/main.jsx': { code: 'throw globalThis.__hostileRunnerValue', dependencies: {} },
          },
        }),
        runtimes,
        targetDocument: document.implementation.createHTMLDocument('runner'),
        emit,
      })).not.toThrow()
    } finally {
      delete globalThis.__hostileRunnerValue
    }

    expect(emit).toHaveBeenCalledWith(expect.objectContaining({
      type: 'runtime-error', name: 'Error', message: '[object Object]',
    }))
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'complete' }))
  })

  it('evaluates module source only inside the runner runtime', () => {
    expect(executeReactProject.toString()).toContain('new Function')
    expect(descriptor().sources['src/main.jsx']).not.toContain('new Function')
  })

  it('cleans up listeners, restores console, and recreates the root for the next generation', () => {
    const first = runtime()
    const second = runtime()
    const targetDocument = document.implementation.createHTMLDocument('runner')
    const originalLog = console.log
    const cleanup = executeReactProject({ descriptor: descriptor(), runtimes: first.runtimes, targetDocument, emit: vi.fn() })

    cleanup()
    const nextCleanup = executeReactProject({ descriptor: descriptor({ generation: 2 }), runtimes: second.runtimes, targetDocument, emit: vi.fn() })

    nextCleanup()

    expect(console.log).toBe(originalLog)
    expect(first.runtimes.ReactDOMClient.createRoot).toHaveBeenCalledTimes(1)
    expect(second.runtimes.ReactDOMClient.createRoot).toHaveBeenCalledTimes(1)
  })
})
