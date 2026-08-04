function catalogEntry(label, type, detail) {
  return Object.freeze({ label, type, detail })
}

function memberCatalogFor(type, properties, methods) {
  return Object.freeze([
    ...properties.map((label) => catalogEntry(label, 'property', `${type} property`)),
    ...methods.map((label) => catalogEntry(label, 'method', `${type} method`)),
  ])
}

const memberCatalog = Object.freeze({
  array: memberCatalogFor('Array', ['length'], [
    'at', 'concat', 'copyWithin', 'entries', 'every', 'fill', 'filter', 'find',
    'findIndex', 'flat', 'flatMap', 'forEach', 'includes', 'indexOf', 'join',
    'keys', 'lastIndexOf', 'map', 'pop', 'push', 'reduce', 'reduceRight',
    'reverse', 'shift', 'slice', 'some', 'sort', 'splice', 'toReversed',
    'toSorted', 'toSpliced', 'unshift', 'values', 'with',
  ]),
  string: memberCatalogFor('String', ['length'], [
    'at', 'charAt', 'charCodeAt', 'codePointAt', 'concat', 'endsWith',
    'includes', 'indexOf', 'lastIndexOf', 'localeCompare', 'match', 'matchAll',
    'normalize', 'padEnd', 'padStart', 'repeat', 'replace', 'replaceAll',
    'search', 'slice', 'split', 'startsWith', 'substring', 'toLocaleLowerCase',
    'toLocaleUpperCase', 'toLowerCase', 'toString', 'toUpperCase', 'trim',
    'trimEnd', 'trimStart', 'valueOf',
  ]),
  object: memberCatalogFor('Object', [], [
    'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString',
    'toString', 'valueOf',
  ]),
  map: memberCatalogFor('Map', ['size'], [
    'clear', 'delete', 'entries', 'forEach', 'get', 'has', 'keys', 'set', 'values',
  ]),
  set: memberCatalogFor('Set', ['size'], [
    'add', 'clear', 'delete', 'entries', 'forEach', 'has', 'keys', 'values',
  ]),
  date: memberCatalogFor('Date', [], [
    'getDate', 'getDay', 'getFullYear', 'getHours', 'getMilliseconds',
    'getMinutes', 'getMonth', 'getSeconds', 'getTime', 'getTimezoneOffset',
    'getUTCDate', 'getUTCDay', 'getUTCFullYear', 'getUTCHours',
    'getUTCMilliseconds', 'getUTCMinutes', 'getUTCMonth', 'getUTCSeconds',
    'setDate', 'setFullYear', 'setHours', 'setMilliseconds', 'setMinutes',
    'setMonth', 'setSeconds', 'setTime', 'toDateString', 'toISOString',
    'toJSON', 'toLocaleDateString', 'toLocaleString', 'toLocaleTimeString',
    'toString', 'toTimeString', 'toUTCString', 'valueOf',
  ]),
  promise: memberCatalogFor('Promise', [], ['catch', 'finally', 'then']),
  math: memberCatalogFor('Math', [
    'E', 'LN2', 'LN10', 'LOG2E', 'LOG10E', 'PI', 'SQRT1_2', 'SQRT2',
  ], [
    'abs', 'acos', 'acosh', 'asin', 'asinh', 'atan', 'atan2', 'atanh', 'cbrt',
    'ceil', 'clz32', 'cos', 'cosh', 'exp', 'expm1', 'floor', 'fround', 'hypot',
    'imul', 'log', 'log10', 'log1p', 'log2', 'max', 'min', 'pow', 'random',
    'round', 'sign', 'sin', 'sinh', 'sqrt', 'tan', 'tanh', 'trunc',
  ]),
  json: memberCatalogFor('JSON', [], ['parse', 'stringify']),
  console: memberCatalogFor('Console', [], [
    'assert', 'clear', 'count', 'countReset', 'debug', 'dir', 'dirxml', 'error',
    'group', 'groupCollapsed', 'groupEnd', 'info', 'log', 'table', 'time',
    'timeEnd', 'timeLog', 'trace', 'warn',
  ]),
  document: memberCatalogFor('Document', [], [
    'addEventListener', 'createElement', 'getElementById', 'querySelector',
    'querySelectorAll', 'removeEventListener', 'write', 'writeln',
  ]),
  window: memberCatalogFor('Window', [], [
    'addEventListener', 'alert', 'clearInterval', 'clearTimeout', 'confirm',
    'fetch', 'prompt', 'removeEventListener', 'setInterval', 'setTimeout',
  ]),
})

const commonMembers = memberCatalogFor('Common', ['length'], [
  'hasOwnProperty', 'toString', 'valueOf',
])

const globalMemberTypes = Object.freeze({
  Math: 'math',
  JSON: 'json',
  console: 'console',
  document: 'document',
  window: 'window',
})

function memberAccessAt(source, pos) {
  const match = source.slice(0, pos).match(/([A-Za-z_$][\w$]*)\.([\w$]*)$/)
  return match ? {
    objectName: match[1],
    propertyFrom: pos - match[2].length,
  } : null
}

function inferDeclaredType(sourceBeforeCursor, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const declaration = new RegExp(
    `(?:const|let|var)\\s+${escaped}\\s*=\\s*([^;\\n]+)`,
    'g',
  )
  const matches = [...sourceBeforeCursor.matchAll(declaration)]
  const initializer = matches.at(-1)?.[1]?.trim() ?? ''

  if (/^\[/.test(initializer) || /^new\s+Array\b/.test(initializer)) return 'array'
  if (/^['"`]/.test(initializer) || /^new\s+String\b/.test(initializer)) return 'string'
  if (/^\{/.test(initializer) || /^new\s+Object\b/.test(initializer)) return 'object'

  for (const type of ['Map', 'Set', 'Date', 'Promise']) {
    if (new RegExp(`^new\\s+${type}\\b`).test(initializer)) return type.toLowerCase()
  }

  return null
}

export function javascriptMemberCompletionSource(context) {
  const source = context.state.doc.toString()
  const access = memberAccessAt(source, context.pos)
  if (!access) return null

  const sourceBeforeCursor = source.slice(0, context.pos)
  const type = globalMemberTypes[access.objectName] ??
    inferDeclaredType(sourceBeforeCursor, access.objectName)

  return {
    from: access.propertyFrom,
    options: memberCatalog[type] ?? commonMembers,
    validFor: /^\w*$/,
  }
}
