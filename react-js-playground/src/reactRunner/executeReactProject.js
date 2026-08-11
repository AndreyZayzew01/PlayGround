import { serializeForMessage } from './serializeForMessage.js'

function readProperty(value, property) {
  try {
    return value?.[property]
  } catch {
    return undefined
  }
}

function safeString(value) {
  try {
    return String(value)
  } catch {
    return '[Unserializable value]'
  }
}

function normalizeError(error, source) {
  const rawName = readProperty(error, 'name')
  const rawMessage = readProperty(error, 'message')
  const rawStack = readProperty(error, 'stack')
  const name = typeof rawName === 'string' && rawName ? rawName : 'Error'
  return {
    source,
    severity: 'error',
    name,
    message: safeString(typeof rawMessage === 'undefined' ? error : rawMessage),
    stack: typeof rawStack === 'string' ? rawStack : null,
    line: null,
    column: null,
  }
}

function scheduleAfterPaint(targetWindow, callback) {
  if (typeof targetWindow.requestAnimationFrame === 'function') {
    let secondFrame = null
    const firstFrame = targetWindow.requestAnimationFrame(() => {
      secondFrame = targetWindow.requestAnimationFrame(callback)
    })
    return () => {
      targetWindow.cancelAnimationFrame?.(firstFrame)
      if (secondFrame !== null) targetWindow.cancelAnimationFrame?.(secondFrame)
    }
  }

  const timeout = targetWindow.setTimeout(callback, 0)
  return () => targetWindow.clearTimeout(timeout)
}

export function executeReactProject({ descriptor, runtimes, targetDocument, emit }) {
  const cache = new Map()
  let root = null
  const runtimeModules = new Map([
    ['react', runtimes.React],
    ['react/jsx-runtime', runtimes.ReactJsxRuntime],
  ])
  const originalConsole = new Map()
  const targetWindow = targetDocument.defaultView ?? globalThis
  const rootElement = targetDocument.createElement('div')
  rootElement.id = 'root'
  const style = targetDocument.createElement('style')
  style.textContent = descriptor.css
  let active = true
  let renderFailed = false
  let cancelRenderConfirmation = () => {}

  targetDocument.head.replaceChildren(style)
  targetDocument.body.replaceChildren(rootElement)

  function post(type, details = {}) {
    if (active) emit({ type, ...details })
  }

  function report(error) {
    renderFailed = true
    post('runtime-error', normalizeError(error, descriptor.entry))
  }

  const reactDomClient = {
    ...runtimes.ReactDOMClient,
    createRoot(container, options = {}) {
      const originalOnUncaughtError = options.onUncaughtError
      root = runtimes.ReactDOMClient.createRoot(container, {
        ...options,
        onUncaughtError(error, errorInfo) {
          report(error)
          originalOnUncaughtError?.(error, errorInfo)
        },
      })
      const mountedRoot = root
      return {
        render(...args) {
          renderFailed = false
          cancelRenderConfirmation()
          mountedRoot.render(...args)
          cancelRenderConfirmation = scheduleAfterPaint(targetWindow, () => {
            if (!renderFailed) post('render-success')
          })
        },
        unmount: (...args) => mountedRoot.unmount(...args),
      }
    },
  }
  runtimeModules.set('react-dom/client', reactDomClient)

  function load(id) {
    if (runtimeModules.has(id)) return runtimeModules.get(id)
    if (/\.css$/i.test(id)) return {}
    if (cache.has(id)) return cache.get(id).exports
    const record = descriptor.modules[id]
    if (!record) throw new Error(`Module not found: ${id}`)

    const module = { exports: {} }
    cache.set(id, module)
    const localRequire = (specifier) => {
      const dependency = record.dependencies?.[specifier]
      if (!dependency) throw new Error(`Module not found: ${specifier}`)
      return load(dependency)
    }
    const factory = new Function('module', 'exports', 'require', 'document', `${record.code}\n//# sourceURL=${id}`)
    factory(module, module.exports, localRequire, targetDocument)
    return module.exports
  }

  for (const level of ['log', 'info', 'warn', 'error']) {
    const original = console[level]
    originalConsole.set(level, original)
    console[level] = (...args) => {
      original.apply(console, args)
      post('console', { level, args: args.map((argument) => serializeForMessage(argument)) })
    }
  }

  const onError = (event) => report(event.error ?? event.message)
  const onUnhandledRejection = (event) => {
    post('unhandled-rejection', normalizeError(event.reason, descriptor.entry))
  }
  targetWindow.addEventListener?.('error', onError)
  targetWindow.addEventListener?.('unhandledrejection', onUnhandledRejection)

  try {
    load(descriptor.entry)
  } catch (error) {
    report(error)
  } finally {
    post('complete')
  }

  return () => {
    if (!active) return
    active = false
    cancelRenderConfirmation()
    targetWindow.removeEventListener?.('error', onError)
    targetWindow.removeEventListener?.('unhandledrejection', onUnhandledRejection)
    for (const [level, original] of originalConsole) console[level] = original
    root?.unmount?.()
  }
}
