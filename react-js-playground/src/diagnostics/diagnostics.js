import { t } from '../i18n/i18n.js'

const referencePattern = /^(?:ReferenceError:\s*)?(.+?) is not defined$/
const reactHooks = new Set([
  'use',
  'useActionState',
  'useCallback',
  'useContext',
  'useDebugValue',
  'useDeferredValue',
  'useEffect',
  'useEffectEvent',
  'useId',
  'useImperativeHandle',
  'useInsertionEffect',
  'useLayoutEffect',
  'useMemo',
  'useOptimistic',
  'useReducer',
  'useRef',
  'useState',
  'useSyncExternalStore',
  'useTransition',
])
const reactRuntimePatterns = [
  {
    pattern: /Cannot read propert(?:y|ies) of (?:null|undefined)/i,
    explanation: 'diagnostic.reactNullishProperty',
    suggestion: 'diagnostic.reactNullishPropertyFix',
  },
  {
    pattern: /Maximum update depth exceeded/i,
    explanation: 'diagnostic.reactUpdateLoop',
    suggestion: 'diagnostic.reactUpdateLoopFix',
  },
  {
    pattern: /Element type is invalid/i,
    explanation: 'diagnostic.reactInvalidElement',
    suggestion: 'diagnostic.reactInvalidElementFix',
  },
  {
    pattern: /Objects are not valid as a React child/i,
    explanation: 'diagnostic.reactObjectChild',
    suggestion: 'diagnostic.reactObjectChildFix',
  },
  {
    pattern: /Invalid hook call/i,
    explanation: 'diagnostic.reactInvalidHookCall',
    suggestion: 'diagnostic.reactInvalidHookCallFix',
  },
]

const cleanMessage = (message) => String(message).replace(/\s+/g, ' ').trim()

function missingReactHook(input) {
  if (!/\.[jt]sx?$/.test(input.source || '')) return null
  const name = cleanMessage(input.message).match(referencePattern)?.[1]
  return reactHooks.has(name) ? name : null
}

function reactRuntimeGuidance(input) {
  if (!/\.[jt]sx?$/.test(input.source || '')) return null
  const message = cleanMessage(input.message)
  return reactRuntimePatterns.find(({ pattern }) => pattern.test(message)) ?? null
}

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
  const hook = missingReactHook(input)
  if (hook) return t(language, 'diagnostic.missingReactHook', { name: hook })
  const guidance = reactRuntimeGuidance(input)
  if (guidance) return t(language, guidance.explanation)
  if (reactExplanations[input.code]) return t(language, reactExplanations[input.code])
  const normalized = cleanMessage(input.message)
  const referenceMatch = normalized.match(referencePattern)
  if (referenceMatch) {
    return t(language, 'diagnostic.undefinedName', { name: referenceMatch[1] })
  }
  return t(language, 'diagnostic.unknown')
}

function suggest(input, language) {
  const hook = missingReactHook(input)
  if (hook) return t(language, 'diagnostic.importReactHook', { name: hook })
  const guidance = reactRuntimeGuidance(input)
  return guidance ? t(language, guidance.suggestion) : null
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
    suggestion: suggest(input, language),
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
