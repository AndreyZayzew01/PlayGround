function previewBootstrap() {
  const MAX_DEPTH = 4
  const MAX_ITEMS = 100
  const ASYNC_FUNCTION_LINE_OFFSET = 3
  const style = document.getElementById('playground-style')
  const sendToParent = parent.postMessage.bind(parent)
  const now = performance.now.bind(performance)
  let payload = null
  let hasAcceptedRun = false

  function safeString(value) {
    try {
      return String(value)
    } catch {
      return '[Unserializable value]'
    }
  }

  function readProperty(value, property) {
    try {
      return value[property]
    } catch {
      return undefined
    }
  }

  function safeErrorMessage(error) {
    if (
      error !== null &&
      (typeof error === 'object' || typeof error === 'function')
    ) {
      const message = readProperty(error, 'message')
      if (typeof message !== 'undefined') return safeString(message)
    }
    return safeString(error)
  }

  function describeNode(value) {
    if (value.nodeType === Node.DOCUMENT_NODE) return '#document'
    if (value.nodeType === Node.TEXT_NODE) {
      return `#text("${safeString(value.textContent).slice(0, 80)}")`
    }
    if (value.nodeType !== Node.ELEMENT_NODE) {
      return `[DOM Node ${safeString(value.nodeName)}]`
    }

    const tag = safeString(value.tagName).toLowerCase()
    const id = value.id ? `#${safeString(value.id)}` : ''
    const className = typeof value.className === 'string' && value.className.trim()
      ? `.${value.className.trim().split(/\s+/).join('.')}`
      : ''
    return `<${tag}${id}${className}>`
  }

  function serialize(value, depth = 0, ancestors = new WeakSet()) {
    try {
      if (
        value === null ||
        typeof value === 'undefined' ||
        typeof value === 'string' ||
        typeof value === 'boolean' ||
        typeof value === 'number' ||
        typeof value === 'bigint'
      ) {
        return value
      }
      if (typeof value === 'symbol') return `[${safeString(value)}]`
      if (typeof value === 'function') {
        return `[Function ${value.name || 'anonymous'}]`
      }
      if (typeof Node !== 'undefined' && value instanceof Node) {
        return describeNode(value)
      }
      if (depth >= MAX_DEPTH) return '[Max Depth]'
      if (ancestors.has(value)) return '[Circular]'

      ancestors.add(value)
      try {
        if (Array.isArray(value)) {
          const itemLimit = value.length > MAX_ITEMS ? MAX_ITEMS - 1 : MAX_ITEMS
          const result = Array.from(
            { length: Math.min(value.length, itemLimit) },
            (_, index) => serialize(value[index], depth + 1, ancestors),
          )
          if (value.length > MAX_ITEMS) {
            result.push(`[... ${value.length - itemLimit} more items]`)
          }
          return result
        }

        if (value instanceof Date) {
          return Number.isNaN(value.getTime())
            ? '[Date Invalid]'
            : `[Date ${value.toISOString()}]`
        }

        if (value instanceof Error) {
          const name = readProperty(value, 'name')
          const message = readProperty(value, 'message')
          const stack = readProperty(value, 'stack')
          return {
            name: safeString(name ?? 'Error'),
            message: safeString(message ?? value),
            stack: typeof stack === 'string' ? stack : null,
          }
        }

        const keys = Object.keys(value)
        const keyLimit = keys.length > MAX_ITEMS ? MAX_ITEMS - 1 : MAX_ITEMS
        const result = Object.create(null)
        for (const key of keys.slice(0, keyLimit)) {
          try {
            result[key] = serialize(value[key], depth + 1, ancestors)
          } catch (error) {
            result[key] = `[Thrown: ${safeErrorMessage(error)}]`
          }
        }
        if (keys.length > MAX_ITEMS) {
          result['[Truncated]'] = `${keys.length - keyLimit} more keys`
        }
        return result
      } finally {
        ancestors.delete(value)
      }
    } catch (error) {
      return `[Unserializable: ${safeErrorMessage(error)}]`
    }
  }

  function normalizeError(error, location = {}) {
    const message = safeErrorMessage(error)
    const name = readProperty(error, 'name')
    const stack = readProperty(error, 'stack')
    return {
      source: 'javascript',
      severity: 'error',
      name: typeof name === 'string' && name ? name : 'Error',
      message,
      stack: typeof stack === 'string' ? stack : null,
      line: Number.isInteger(location.line) ? location.line : null,
      column: Number.isInteger(location.column) ? location.column : null,
    }
  }

  function normalizeUserLocation(line, column) {
    const userLine = Number(line) - ASYNC_FUNCTION_LINE_OFFSET
    const userColumn = Number(column)
    if (
      Number.isInteger(userLine) &&
      userLine > 0 &&
      Number.isInteger(userColumn) &&
      userColumn > 0
    ) {
      return { line: userLine, column: userColumn }
    }
    return {}
  }

  function userCodeLocation(error) {
    const stack = readProperty(error, 'stack')
    if (typeof stack !== 'string') return {}

    for (const frame of stack.split('\n')) {
      const match = frame.match(
        /(?:^|[/\s(@])playground-user\.js:(\d+):(\d+)(?=$|[\s)])/,
      )
      if (!match) continue
      return normalizeUserLocation(match[1], match[2])
    }
    return {}
  }

  function errorEventLocation(event, error) {
    const stackLocation = userCodeLocation(error)
    if (Number.isInteger(stackLocation.line)) return stackLocation

    const filename = readProperty(event, 'filename')
    if (
      typeof filename !== 'string' ||
      !/(?:^|\/)playground-user\.js$/.test(filename)
    ) {
      return {}
    }
    return normalizeUserLocation(
      readProperty(event, 'lineno'),
      readProperty(event, 'colno'),
    )
  }

  function timeoutError() {
    return {
      source: 'javascript',
      severity: 'error',
      name: 'TimeoutError',
      code: 'runtime.timeout',
      message: 'Execution timed out',
      stack: null,
      line: null,
      column: null,
    }
  }

  function post(type, details = {}) {
    if (!payload) return
    sendToParent({
      ...details,
      channel: 'playground',
      type,
      runId: payload.runId,
      token: payload.token,
    }, '*')
  }

  for (const level of ['log', 'info', 'warn', 'error']) {
    const original = console[level].bind(console)
    console[level] = (...args) => {
      original(...args)
      post('console', {
        level,
        args: serialize(args),
      })
    }
  }

  window.addEventListener('error', (event) => {
    const error = readProperty(event, 'error') ?? readProperty(event, 'message')
    post('runtime-error', normalizeError(
      error,
      errorEventLocation(event, error),
    ))
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = readProperty(event, 'reason')
    post(
      'unhandled-rejection',
      normalizeError(reason, userCodeLocation(reason)),
    )
  })

  function isRunPayload(data) {
    return Boolean(
      data &&
      typeof data === 'object' &&
      data.channel === 'playground' &&
      data.type === 'run' &&
      typeof data.runId === 'string' &&
      data.runId.length > 0 &&
      typeof data.token === 'string' &&
      data.token.length > 0 &&
      typeof data.html === 'string' &&
      typeof data.css === 'string' &&
      typeof data.javascript === 'string' &&
      typeof data.guardIdentifier === 'string' &&
      /^[$A-Z_a-z][$\w]*$/.test(data.guardIdentifier) &&
      Number.isFinite(data.timeoutMs) &&
      data.timeoutMs > 0
    )
  }

  async function executeRun() {
    document.body.innerHTML = payload.html
    style.textContent = payload.css
    const timeoutSentinel = {}

    try {
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
      const deadline = now() + payload.timeoutMs
      const guard = () => {
        if (now() > deadline) throw timeoutSentinel
      }
      const execute = new AsyncFunction(
        payload.guardIdentifier,
        `"use strict";\n${payload.javascript}\n//# sourceURL=playground-user.js`,
      )
      const result = await execute(guard)
      post('result', { value: serialize(result) })
    } catch (error) {
      post(
        'runtime-error',
        error === timeoutSentinel
          ? timeoutError()
          : normalizeError(error, userCodeLocation(error)),
      )
    } finally {
      post('complete')
    }
  }

  function acceptRun(event) {
    if (
      hasAcceptedRun ||
      event.source !== parent ||
      !isRunPayload(event.data)
    ) {
      return
    }

    hasAcceptedRun = true
    payload = event.data
    window.removeEventListener('message', acceptRun)
    void executeRun()
  }

  window.addEventListener('message', acceptRun)
  sendToParent({ channel: 'playground', type: 'ready' }, '*')
}

export const PREVIEW_DOCUMENT = `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style id="playground-style"></style>
  </head>
  <body>
    <script>(${previewBootstrap.toString()})()</script>
  </body>
</html>`
