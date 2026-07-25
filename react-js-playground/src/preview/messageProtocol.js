export const PREVIEW_EVENT_TYPES = new Set([
  'ready',
  'console',
  'runtime-error',
  'unhandled-rejection',
  'result',
  'complete',
])

const bytesToHex = (bytes) =>
  Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('')

const random128BitHex = () =>
  bytesToHex(crypto.getRandomValues(new Uint8Array(16)))

export function createRunIdentity() {
  return {
    runId: crypto.randomUUID(),
    token: random128BitHex(),
    guardIdentifier: `__playgroundGuard_${random128BitHex()}`,
    timeoutMs: 2000,
  }
}

export function createRunDescriptor(preparedProject, identity) {
  return {
    runId: identity.runId,
    token: identity.token,
    guardIdentifier: identity.guardIdentifier,
    timeoutMs: identity.timeoutMs,
    html: preparedProject.html,
    css: preparedProject.css,
    javascript: preparedProject.javascript,
  }
}

export function isPreviewEvent(event, iframeWindow, activeRun) {
  if (!iframeWindow || event?.source !== iframeWindow) return false

  const data = event.data
  if (
    !data ||
    typeof data !== 'object' ||
    data.channel !== 'playground' ||
    !PREVIEW_EVENT_TYPES.has(data.type)
  ) {
    return false
  }

  if (data.type === 'ready') return true
  if (!activeRun) return false

  return data.runId === activeRun.runId && data.token === activeRun.token
}
