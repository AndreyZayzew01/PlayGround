import { JSDOM, VirtualConsole } from 'jsdom'
import { afterEach, describe, expect, it } from 'vitest'
import { instrumentJavaScript } from './codeInstrumenter.js'
import { sanitizeHtml } from './htmlSanitizer.js'
import { PREVIEW_DOCUMENT } from './previewDocument.js'

const openPreviewDocuments = []

const baseRun = {
  channel: 'playground',
  type: 'run',
  runId: 'run-1',
  token: 'token-1',
  html: '<main id="preview-node">Ready</main>',
  css: 'main { color: green; }',
  javascript: 'return 5',
  guardIdentifier: '__playgroundGuard_test',
  timeoutMs: 2000,
}

function createPreviewDocument() {
  const messages = []
  const document = new JSDOM(PREVIEW_DOCUMENT, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: new VirtualConsole(),
    beforeParse(window) {
      window.postMessage = (data) => messages.push(data)
    },
  })
  openPreviewDocuments.push(document)
  return { document, messages }
}

function deliverRun(document, run = baseRun) {
  document.window.dispatchEvent(new document.window.MessageEvent('message', {
    source: document.window,
    data: run,
  }))
}

async function waitForMessage(messages, predicate) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const message = messages.find(predicate)
    if (message) return message
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('Timed out waiting for preview message')
}

afterEach(() => {
  for (const document of openPreviewDocuments.splice(0)) {
    document.window.close()
  }
})

describe('PREVIEW_DOCUMENT', () => {
  it('contains only the controlled bootstrap contract', () => {
    expect(PREVIEW_DOCUMENT).toContain('<!doctype html>')
    expect(PREVIEW_DOCUMENT).toContain('<style id="playground-style"></style>')
    expect(PREVIEW_DOCUMENT).toContain("type: 'ready'")
    expect(PREVIEW_DOCUMENT).toContain('new AsyncFunction')
    expect(PREVIEW_DOCUMENT).not.toContain('userHtml')
    expect(PREVIEW_DOCUMENT).not.toContain('userCss')
    expect(PREVIEW_DOCUMENT).not.toContain('userJavascript')
  })

  it('accepts one parent run and installs its HTML and CSS', () => {
    expect(PREVIEW_DOCUMENT).toContain('event.source !== parent')
    expect(PREVIEW_DOCUMENT).toContain("data.type === 'run'")
    expect(PREVIEW_DOCUMENT).toContain('hasAcceptedRun')
    expect(PREVIEW_DOCUMENT).toContain("window.removeEventListener('message', acceptRun)")
    expect(PREVIEW_DOCUMENT).toContain('document.body.innerHTML = payload.html')
    expect(PREVIEW_DOCUMENT).toContain('style.textContent = payload.css')
  })

  it('captures console and global failures', () => {
    for (const level of ['log', 'info', 'warn', 'error']) {
      expect(PREVIEW_DOCUMENT).toContain(`'${level}'`)
    }
    expect(PREVIEW_DOCUMENT).toContain("window.addEventListener('error'")
    expect(PREVIEW_DOCUMENT).toContain("window.addEventListener('unhandledrejection'")
    expect(PREVIEW_DOCUMENT).toContain("'runtime-error'")
    expect(PREVIEW_DOCUMENT).toContain("'unhandled-rejection'")
  })

  it('bounds serialization and labels unsafe values', () => {
    expect(PREVIEW_DOCUMENT).toContain('MAX_DEPTH = 4')
    expect(PREVIEW_DOCUMENT).toContain('MAX_ITEMS = 100')
    expect(PREVIEW_DOCUMENT).toContain("'[Circular]'")
    expect(PREVIEW_DOCUMENT).toContain('`[Function ${value.name || \'anonymous\'}]`')
    expect(PREVIEW_DOCUMENT).toContain('describeNode(value)')
  })

  it('runs instrumented JavaScript with a deadline and reports completion', () => {
    expect(PREVIEW_DOCUMENT).toContain(
      'const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor',
    )
    expect(PREVIEW_DOCUMENT).toContain(
      'const now = performance.now.bind(performance)',
    )
    expect(PREVIEW_DOCUMENT).toContain(
      'const deadline = now() + payload.timeoutMs',
    )
    expect(PREVIEW_DOCUMENT).toContain(
      'const timeoutSentinel = {}',
    )
    expect(PREVIEW_DOCUMENT).toContain(
      'if (now() > deadline) throw timeoutSentinel',
    )
    expect(PREVIEW_DOCUMENT).toContain('payload.guardIdentifier')
    expect(PREVIEW_DOCUMENT).toContain('"use strict";\\n${payload.javascript}\\n//# sourceURL=playground-user.js')
    expect(PREVIEW_DOCUMENT).toContain("post('result'")
    expect(PREVIEW_DOCUMENT).toContain("post('complete')")
  })

  it('recognizes timeouts only by closure-private sentinel identity', () => {
    expect(PREVIEW_DOCUMENT).toContain('error === timeoutSentinel')
    expect(PREVIEW_DOCUMENT).toContain('normalizeError(error, userCodeLocation(error))')
    expect(PREVIEW_DOCUMENT).toContain("name: 'TimeoutError'")
    expect(PREVIEW_DOCUMENT).toContain("code: 'runtime.timeout'")
    expect(PREVIEW_DOCUMENT).toContain("message: 'Execution timed out'")
    expect(PREVIEW_DOCUMENT).toContain('stack: null')
    expect(PREVIEW_DOCUMENT).not.toContain(
      "message === '__PLAYGROUND_TIMEOUT__'",
    )
    expect(PREVIEW_DOCUMENT).not.toContain('guardIdentifier: payload.guardIdentifier')
  })

  it('runs once and emits bounded console, result, and completion messages', async () => {
    const { document, messages } = createPreviewDocument()
    const javascript = `
      const circular = {}
      circular.self = circular
      console.log(
        function named() {},
        document.body,
        circular,
        Array.from({ length: 105 }, (_, index) => index),
      )
      return { nested: { one: { two: { three: { four: true } } } } }
    `

    deliverRun(document, { ...baseRun, javascript })
    await waitForMessage(messages, ({ type }) => type === 'complete')

    expect(messages.map(({ type }) => type)).toEqual([
      'ready',
      'console',
      'result',
      'complete',
    ])
    expect(document.window.document.body.innerHTML).toBe(
      '<main id="preview-node">Ready</main>',
    )
    expect(
      document.window.document.getElementById('playground-style').textContent,
    ).toBe(baseRun.css)

    const consoleMessage = messages.find(({ type }) => type === 'console')
    expect(consoleMessage.args[0]).toBe('[Function named]')
    expect(consoleMessage.args[1]).toBe('<body>')
    expect(consoleMessage.args[2]).toEqual({ self: '[Circular]' })
    expect(consoleMessage.args[3]).toHaveLength(100)
    expect(consoleMessage.args[3].at(-1)).toBe('[... 6 more items]')
    expect(messages.find(({ type }) => type === 'result').value).toEqual({
      nested: { one: { two: { three: '[Max Depth]' } } },
    })

    const messageCount = messages.length
    deliverRun(document, {
      ...baseRun,
      runId: 'run-2',
      token: 'token-2',
      html: '<p>Second run</p>',
      javascript: 'return "second run"',
    })
    await new Promise((resolve) => setTimeout(resolve, 10))

    expect(messages).toHaveLength(messageCount)
    expect(document.window.document.body.innerHTML).toContain('preview-node')
  })

  it('cannot execute a nested iframe srcdoc after HTML preparation', async () => {
    const { document, messages } = createPreviewDocument()
    const prepared = sanitizeHtml(`
      <template><iframe srcdoc="&lt;script&gt;parent.postMessage({ type: 'owned' }, '*')&lt;/script&gt;"></iframe></template>
      <iframe srcdoc="&lt;script&gt;parent.postMessage({ type: 'owned' }, '*')&lt;/script&gt;"></iframe>
      <p id="safe">Safe</p>
    `)

    deliverRun(document, {
      ...baseRun,
      html: prepared.html,
      javascript: 'return "safe"',
    })
    await waitForMessage(messages, ({ type }) => type === 'complete')
    await new Promise((resolve) => setTimeout(resolve, 10))

    expect(prepared.warnings).toEqual([
      expect.objectContaining({
        code: 'html.unsafeElement',
        variables: { name: 'iframe' },
      }),
      expect.objectContaining({
        code: 'html.unsafeElement',
        variables: { name: 'iframe' },
      }),
    ])
    expect(document.window.document.querySelector('iframe')).toBeNull()
    expect(document.window.document.querySelector('template')?.content.querySelector('iframe'))
      .toBeNull()
    expect(document.window.document.getElementById('safe')).toBeTruthy()
    expect(messages.some(({ type }) => type === 'owned')).toBe(false)
  })

  it('caps the top-level console argument list at 100 entries', async () => {
    const { document, messages } = createPreviewDocument()
    deliverRun(document, {
      ...baseRun,
      javascript: `
        console.log(...Array.from({ length: 101 }, (_, index) => index))
        return 'complete'
      `,
    })

    const consoleMessage = await waitForMessage(
      messages,
      ({ type }) => type === 'console',
    )
    await waitForMessage(messages, ({ type }) => type === 'complete')

    expect(consoleMessage.args).toHaveLength(100)
    expect(consoleMessage.args.slice(0, 99)).toEqual(
      Array.from({ length: 99 }, (_, index) => index),
    )
    expect(consoleMessage.args.at(-1)).toBe('[... 2 more items]')
  })

  it('normalizes a top-level timeout and still completes', async () => {
    const { document, messages } = createPreviewDocument()
    const instrumented = instrumentJavaScript(
      'while (true) {}',
      baseRun.guardIdentifier,
    )
    deliverRun(document, {
      ...baseRun,
      timeoutMs: 1,
      javascript: instrumented.code,
    })

    const error = await waitForMessage(
      messages,
      ({ type }) => type === 'runtime-error',
    )
    await waitForMessage(messages, ({ type }) => type === 'complete')

    expect(error).toEqual(expect.objectContaining({
      name: 'TimeoutError',
      code: 'runtime.timeout',
      message: 'Execution timed out',
      stack: null,
    }))
    expect(JSON.stringify(error)).not.toContain('__PLAYGROUND_TIMEOUT__')
    expect(JSON.stringify(error)).not.toContain('__playgroundGuard_test')
    expect(messages.filter(({ type }) => type === 'runtime-error')).toHaveLength(1)
    expect(messages.filter(({ type }) => type === 'complete')).toHaveLength(1)
  })

  it('keeps the timeout guard on a trusted clock after user monkeypatching', async () => {
    const { document, messages } = createPreviewDocument()
    const instrumented = instrumentJavaScript(`
      performance.now = () => 0
      let iterations = 0
      while (iterations < 1_000_000) iterations += 1
      return 'guard bypassed'
    `, baseRun.guardIdentifier)
    deliverRun(document, {
      ...baseRun,
      timeoutMs: 0.1,
      javascript: instrumented.code,
    })

    await waitForMessage(messages, ({ type }) => type === 'complete')

    expect(messages.find(({ type }) => type === 'runtime-error'))
      .toEqual(expect.objectContaining({
        code: 'runtime.timeout',
        name: 'TimeoutError',
      }))
    expect(messages.some(({ type }) => type === 'result')).toBe(false)
  })

  it('still runs ordinary code that replaces the public clock', async () => {
    const { document, messages } = createPreviewDocument()
    deliverRun(document, {
      ...baseRun,
      javascript: `
        performance.now = () => 0
        return 7
      `,
    })

    await waitForMessage(messages, ({ type }) => type === 'complete')

    expect(messages.find(({ type }) => type === 'result')?.value).toBe(7)
    expect(messages.some(({ type }) => type === 'runtime-error')).toBe(false)
  })

  it.each([
    ['thrown error', "throw new Error('__PLAYGROUND_TIMEOUT__')"],
    [
      'rejected promise',
      "await Promise.reject(new Error('__PLAYGROUND_TIMEOUT__'))",
    ],
  ])('preserves a spoofed timeout string from a %s', async (
    _label,
    javascript,
  ) => {
    const { document, messages } = createPreviewDocument()
    deliverRun(document, { ...baseRun, javascript })

    const error = await waitForMessage(
      messages,
      ({ type }) => type === 'runtime-error',
    )

    expect(error).toEqual(expect.objectContaining({
      name: 'Error',
      message: '__PLAYGROUND_TIMEOUT__',
    }))
    expect(error).not.toHaveProperty('code')
  })

  it('extracts a user-code position from a caught AsyncFunction stack', async () => {
    const { document, messages } = createPreviewDocument()
    const instrumented = instrumentJavaScript('user()', baseRun.guardIdentifier)
    deliverRun(document, {
      ...baseRun,
      javascript: instrumented.code,
    })

    const error = await waitForMessage(
      messages,
      ({ type }) => type === 'runtime-error',
    )

    expect(error).toEqual(expect.objectContaining({
      name: 'ReferenceError',
      message: 'user is not defined',
      line: 1,
      column: 1,
    }))
  })

  it('does not infer a position from unrelated stack frames', async () => {
    const { document, messages } = createPreviewDocument()
    deliverRun(document, {
      ...baseRun,
      javascript: `
        const failure = new Error('outside')
        failure.stack = 'Error: outside\\n    at helper (application.js:9:4)'
        throw failure
      `,
    })

    const error = await waitForMessage(
      messages,
      ({ type }) => type === 'runtime-error',
    )

    expect(error).toEqual(expect.objectContaining({
      message: 'outside',
      line: null,
      column: null,
    }))
  })

  it('extracts a user-code position from an asynchronous window error', async () => {
    const { document, messages } = createPreviewDocument()
    const instrumented = instrumentJavaScript(
      'setTimeout(() => user(), 0)',
      baseRun.guardIdentifier,
    )
    deliverRun(document, {
      ...baseRun,
      javascript: instrumented.code,
    })

    const error = await waitForMessage(
      messages,
      ({ type, message }) =>
        type === 'runtime-error' && message === 'user is not defined',
    )

    expect(error).toEqual(expect.objectContaining({
      name: 'ReferenceError',
      line: 1,
      column: instrumented.code.indexOf('user') + 1,
    }))
  })

  it('extracts a user-code position from an asynchronous rejection reason', async () => {
    const { document, messages } = createPreviewDocument()
    const instrumented = instrumentJavaScript(`
      Promise.resolve().then(() => {
        const reason = new Error('promise callback failed')
        const rejection = new Event('unhandledrejection')
        Object.defineProperty(rejection, 'reason', { value: reason })
        window.dispatchEvent(rejection)
      })
      return 'scheduled'
    `, baseRun.guardIdentifier)
    deliverRun(document, {
      ...baseRun,
      javascript: instrumented.code,
    })

    const error = await waitForMessage(
      messages,
      ({ type }) => type === 'unhandled-rejection',
    )

    expect(error).toEqual(expect.objectContaining({
      name: 'Error',
      message: 'promise callback failed',
      line: 3,
      column: 24,
    }))
  })

  it.each([
    ['parenthesized Chromium frame', '    at callback (playground-user.js:7:11)'],
    ['async Chromium frame', '    at async playground-user.js:7:11'],
    ['URL-qualified Chromium frame', '    at callback (http://sandbox/playground-user.js:7:11)'],
    ['Firefox-style frame', 'callback@playground-user.js:7:11'],
  ])('extracts a position from a %s', async (_label, frame) => {
    const { document, messages } = createPreviewDocument()
    deliverRun(document, {
      ...baseRun,
      javascript: `
        const reason = new Error('variant')
        reason.stack = 'Error: variant\\n${frame}'
        const rejection = new Event('unhandledrejection')
        Object.defineProperty(rejection, 'reason', { value: reason })
        window.dispatchEvent(rejection)
        return 'reported'
      `,
    })

    const error = await waitForMessage(
      messages,
      ({ type }) => type === 'unhandled-rejection',
    )

    expect(error).toEqual(expect.objectContaining({
      line: 4,
      column: 11,
    }))
  })

  it('does not expose raw wrapper coordinates from an unrelated error event', async () => {
    const { document, messages } = createPreviewDocument()
    deliverRun(document, {
      ...baseRun,
      javascript: `
        const error = new Error('outside event')
        error.stack = 'Error: outside event\\n    at helper (application.js:9:4)'
        window.dispatchEvent(new ErrorEvent('error', {
          error,
          filename: 'application.js',
          lineno: 99,
          colno: 7,
        }))
        return 'reported'
      `,
    })

    const error = await waitForMessage(
      messages,
      ({ type, message }) =>
        type === 'runtime-error' && message === 'outside event',
    )

    expect(error).toEqual(expect.objectContaining({
      line: null,
      column: null,
    }))
  })

  it('corrects a validated playground filename fallback', async () => {
    const { document, messages } = createPreviewDocument()
    deliverRun(document, {
      ...baseRun,
      javascript: `
        const error = new Error('fallback')
        error.stack = 'Error: fallback\\n    at helper (application.js:9:4)'
        window.dispatchEvent(new ErrorEvent('error', {
          error,
          filename: 'playground-user.js',
          lineno: 7,
          colno: 11,
        }))
        return 'reported'
      `,
    })

    const error = await waitForMessage(
      messages,
      ({ type, message }) =>
        type === 'runtime-error' && message === 'fallback',
    )

    expect(error).toEqual(expect.objectContaining({
      line: 4,
      column: 11,
    }))
  })

  it.each([
    ['thrown', 'throw hostile'],
    ['rejected', 'await Promise.reject(hostile)'],
  ])('serializes a hostile %s value without a secondary failure', async (
    _label,
    failure,
  ) => {
    const { document, messages } = createPreviewDocument()
    deliverRun(document, {
      ...baseRun,
      javascript: `
        const hostile = new Proxy({}, {
          get() { throw new Error('hostile getter') },
        })
        ${failure}
      `,
    })

    const error = await waitForMessage(
      messages,
      ({ type }) => type === 'runtime-error',
    )
    await waitForMessage(messages, ({ type }) => type === 'complete')

    expect(error).toEqual(expect.objectContaining({
      name: 'Error',
      message: '[Unserializable value]',
      stack: null,
    }))
    expect(messages.filter(({ type }) => type === 'runtime-error')).toHaveLength(1)
    expect(messages.filter(({ type }) => type === 'complete')).toHaveLength(1)
  })

  it.each([
    [
      'timer error',
      'runtime-error',
      `setTimeout(() => {
        throw new Error('__PLAYGROUND_TIMEOUT__')
      }, 0)`,
    ],
    [
      'global error',
      'runtime-error',
      `window.dispatchEvent(new ErrorEvent('error', {
        error: new Error('__PLAYGROUND_TIMEOUT__'),
        message: '__PLAYGROUND_TIMEOUT__',
      }))`,
    ],
    [
      'unhandled rejection',
      'unhandled-rejection',
      `const rejection = new Event('unhandledrejection')
      Object.defineProperty(rejection, 'reason', {
        value: new Error('__PLAYGROUND_TIMEOUT__'),
      })
      window.dispatchEvent(rejection)`,
    ],
  ])('preserves a deferred browser failure from %s', async (
    _label,
    eventType,
    scheduleFailure,
  ) => {
    const { document, messages } = createPreviewDocument()
    deliverRun(document, {
      ...baseRun,
      javascript: `${scheduleFailure}\nreturn 'scheduled'`,
    })

    const error = await waitForMessage(
      messages,
      ({ type }) => type === eventType,
    )

    expect(error).toEqual(expect.objectContaining({
      name: 'Error',
      message: '__PLAYGROUND_TIMEOUT__',
    }))
    expect(error).not.toHaveProperty('code')
    expect(messages.filter(({ type }) => type === eventType)).toHaveLength(1)
  })
})
