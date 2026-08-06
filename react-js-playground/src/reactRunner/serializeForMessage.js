const MAX_DEPTH = 4
const MAX_ITEMS = 100
const MAX_STRING_LENGTH = 10000

function safeString(value) {
  try {
    return String(value)
  } catch {
    return '[Unserializable value]'
  }
}

function limitString(value) {
  if (value.length <= MAX_STRING_LENGTH) return value
  return `${value.slice(0, MAX_STRING_LENGTH)}[... ${value.length - MAX_STRING_LENGTH} more characters]`
}

function readProperty(value, property) {
  try {
    return value[property]
  } catch {
    return undefined
  }
}

function errorMessage(error) {
  const message = readProperty(error, 'message')
  return limitString(safeString(typeof message === 'undefined' ? error : message))
}

function describeNode(value) {
  if (value.nodeType === Node.DOCUMENT_NODE) return '#document'
  if (value.nodeType === Node.TEXT_NODE) {
    return `#text("${limitString(safeString(value.textContent)).slice(0, 80)}")`
  }
  if (value.nodeType !== Node.ELEMENT_NODE) {
    return `[DOM Node ${limitString(safeString(value.nodeName))}]`
  }

  const tag = limitString(safeString(value.tagName)).toLowerCase()
  const id = value.id ? `#${limitString(safeString(value.id))}` : ''
  const className = typeof value.className === 'string' && value.className.trim()
    ? `.${value.className.trim().split(/\s+/).join('.')}`
    : ''
  return `<${tag}${id}${className}>`
}

export function serializeForMessage(value, depth = 0, ancestors = new WeakSet()) {
  try {
    if (value === null || typeof value === 'undefined' || typeof value === 'boolean' || typeof value === 'number' || typeof value === 'bigint') {
      return value
    }
    if (typeof value === 'string') return limitString(value)
    if (typeof value === 'symbol') return `[${limitString(safeString(value))}]`
    if (typeof value === 'function') return `[Function ${limitString(value.name || 'anonymous')}]`
    if (typeof Node !== 'undefined' && value instanceof Node) return describeNode(value)
    if (depth >= MAX_DEPTH) return '[Max Depth]'
    if (ancestors.has(value)) return '[Circular]'

    ancestors.add(value)
    try {
      if (Array.isArray(value)) {
        const itemLimit = value.length > MAX_ITEMS ? MAX_ITEMS - 1 : MAX_ITEMS
        const result = Array.from(
          { length: Math.min(value.length, itemLimit) },
          (_, index) => serializeForMessage(value[index], depth + 1, ancestors),
        )
        if (value.length > MAX_ITEMS) result.push(`[... ${value.length - itemLimit} more items]`)
        return result
      }

      if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? '[Date Invalid]' : `[Date ${value.toISOString()}]`
      }

      if (value instanceof Error) {
        const name = readProperty(value, 'name')
        const stack = readProperty(value, 'stack')
        return {
          name: limitString(safeString(name ?? 'Error')),
          message: errorMessage(value),
          stack: typeof stack === 'string' ? limitString(stack) : null,
        }
      }

      const keys = Object.keys(value)
      const keyLimit = keys.length > MAX_ITEMS ? MAX_ITEMS - 1 : MAX_ITEMS
      const result = Object.create(null)
      for (const key of keys.slice(0, keyLimit)) {
        try {
          result[limitString(key)] = serializeForMessage(value[key], depth + 1, ancestors)
        } catch (error) {
          result[limitString(key)] = `[Thrown: ${errorMessage(error)}]`
        }
      }
      if (keys.length > MAX_ITEMS) result['[Truncated]'] = `${keys.length - keyLimit} more keys`
      return result
    } finally {
      ancestors.delete(value)
    }
  } catch (error) {
    return `[Unserializable: ${errorMessage(error)}]`
  }
}
