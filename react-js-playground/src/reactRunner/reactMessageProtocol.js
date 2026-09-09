export const REACT_RUNNER_EVENT_TYPES = new Set([
  'ready',
  'console',
  'runtime-error',
  'unhandled-rejection',
  'render-success',
  'complete',
])

export function createReactRunDescriptor(compiled, identity, generation) {
  return {
    channel: 'react-playground',
    runId: identity.runId,
    token: identity.token,
    generation,
    entry: compiled.entry,
    modules: compiled.modules,
    css: compiled.css,
    sources: compiled.sources,
  }
}

const isObject = (value) => value !== null && typeof value === 'object'

export function isReactRunDescriptor(data) {
  return Boolean(
    isObject(data) &&
    data.channel === 'react-playground' &&
    typeof data.runId === 'string' && data.runId.length > 0 &&
    typeof data.token === 'string' && data.token.length > 0 &&
    Number.isInteger(data.generation) && data.generation >= 0 &&
    typeof data.entry === 'string' && data.entry.length > 0 &&
    isObject(data.modules) &&
    typeof data.css === 'string' &&
    isObject(data.sources),
  )
}

export function isReactRunnerEvent(event, iframeWindow, activeRun) {
  if (!iframeWindow || event?.source !== iframeWindow) return false

  const data = event.data
  if (
    !isObject(data) ||
    data.channel !== 'react-playground' ||
    !REACT_RUNNER_EVENT_TYPES.has(data.type)
  ) {
    return false
  }

  if (data.type === 'ready') return true
  if (!activeRun) return false

  return (
    data.runId === activeRun.runId &&
    data.token === activeRun.token &&
    data.generation === activeRun.generation
  )
}
