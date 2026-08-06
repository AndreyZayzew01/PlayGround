import { t } from '../i18n/i18n.js'

const referencePattern = /^(?:ReferenceError:\s*)?(.+?) is not defined$/

const cleanMessage = (message) => String(message).replace(/\s+/g, ' ').trim()

function explain(input, language) {
  if (input.code === 'html.scriptTag') return t(language, 'diagnostic.scriptTag')
  if (input.code === 'html.inlineHandler') {
    return t(language, 'diagnostic.inlineHandler', input.variables)
  }
  if (input.code === 'html.unsafeElement') {
    return t(language, 'diagnostic.unsafeElement', input.variables)
  }
  if (input.code === 'html.unsafeAttribute') {
    return t(language, 'diagnostic.unsafeAttribute', input.variables)
  }
  if (input.code === 'html.unsafeUrl') {
    return t(language, 'diagnostic.unsafeUrl', input.variables)
  }
  if (input.code === 'runtime.timeout') return t(language, 'diagnostic.timeout')
  const reactExplanations = {
    'react.missingEntry': 'reactError.missingEntry',
    'react.missingModule': 'reactError.missingImport',
    'react.rootEscape': 'reactError.outsideRoot',
    'react.unsupportedPackage': 'reactError.unsupportedPackage',
    'react.dynamicImport': 'reactError.dynamicImport',
    'react.circularCss': 'reactError.circularCss',
    'react.syntax': 'reactError.compile',
    'react.transform': 'reactError.compile',
    'react.runnerFailure': 'reactError.runner',
  }
  if (reactExplanations[input.code]) return t(language, reactExplanations[input.code])
  const normalized = cleanMessage(input.message)
  const referenceMatch = normalized.match(referencePattern)
  if (referenceMatch) {
    return t(language, 'diagnostic.undefinedName', { name: referenceMatch[1] })
  }
  return t(language, 'diagnostic.unknown')
}

export function normalizeDiagnostic(input, language) {
  const message = cleanMessage(input.message)
  const line = Number.isInteger(input.line) ? input.line : null
  const column = Number.isInteger(input.column) ? input.column : null
  const source = input.source || 'runtime'
  const key = [source, message.toLowerCase(), line ?? '', column ?? ''].join('|')
  return {
    id: key,
    source,
    severity: input.severity || 'error',
    message,
    explanation: explain(input, language),
    line,
    column,
    from: Number.isInteger(input.from) ? input.from : null,
    to: Number.isInteger(input.to) ? input.to : null,
    count: 1,
    runId: input.runId || null,
  }
}

export function dedupeDiagnostics(inputs, language) {
  const byKey = new Map()
  for (const input of inputs) {
    const item = normalizeDiagnostic(input, language)
    const existing = byKey.get(item.id)
    byKey.set(item.id, existing ? { ...existing, count: existing.count + 1 } : item)
  }
  return [...byKey.values()].sort((a, b) =>
    a.source.localeCompare(b.source) ||
    (a.line ?? Number.MAX_SAFE_INTEGER) - (b.line ?? Number.MAX_SAFE_INTEGER) ||
    (a.column ?? Number.MAX_SAFE_INTEGER) - (b.column ?? Number.MAX_SAFE_INTEGER))
}
