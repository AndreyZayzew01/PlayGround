import { syntaxTree } from '@codemirror/language'

function syntaxNodeNames(state, position) {
  const names = []
  let node = syntaxTree(state).resolveInner(Math.max(0, position - 1), 1)

  while (node) {
    names.push(node.name)
    node = node.parent
  }

  return names
}

function isJavaScriptStringOrComment(state, position) {
  const names = syntaxNodeNames(state, position)
  const insideJsxAttribute = names.some((name) => name.includes('JSXAttribute'))

  return !insideJsxAttribute && names.some((name) => (
    name.includes('String') || name.includes('Comment')
  ))
}

function isJsxSyntax(state, position) {
  return syntaxNodeNames(state, position).some((name) => name.startsWith('JSX'))
}

function existingAttributeNames(source) {
  const attributes = new Set()
  const pattern = /(?:^|\s)([A-Za-z_:][\w:.-]*)(?=\s*=|\s|$)/g
  let match

  while ((match = pattern.exec(source))) {
    attributes.add(match[1])
  }

  return [...attributes]
}

export function analyzeJsxCompletionContext(state, position) {
  const source = state.doc.toString()
  const openTagPosition = source.lastIndexOf('<', position - 1)
  const closeTagPosition = source.lastIndexOf('>', position - 1)

  if (
    openTagPosition < 0
    || openTagPosition < closeTagPosition
    || isJavaScriptStringOrComment(state, position)
    || !isJsxSyntax(state, position)
  ) {
    return null
  }

  const tagSource = source.slice(openTagPosition + 1, position)

  if (/^\s*[!/]/.test(tagSource)) {
    return null
  }

  const tagMatch = tagSource.match(/^([A-Za-z][\w-]*)/)

  if (!tagMatch) {
    return tagSource === ''
      ? {
          kind: 'tag',
          from: position,
          to: position,
          prefix: '',
          tagName: null,
          attributeName: null,
          existingAttributes: [],
        }
      : null
  }

  const tagName = tagMatch[1]

  if (tagMatch[0].length === tagSource.length) {
    return {
      kind: 'tag',
      from: openTagPosition + 1,
      to: position,
      prefix: tagName,
      tagName: null,
      attributeName: null,
      existingAttributes: [],
    }
  }

  const attributeSource = tagSource.slice(tagName.length)
  const quotedValue = attributeSource.match(/(?:^|\s)([\w:-]+)\s*=\s*(["'])([^"']*)$/)

  if (quotedValue) {
    const prefix = quotedValue[3]
    return {
      kind: 'value',
      from: position - prefix.length,
      to: position,
      prefix,
      tagName,
      attributeName: quotedValue[1],
      existingAttributes: existingAttributeNames(attributeSource),
    }
  }

  const unquotedValue = attributeSource.match(/(?:^|\s)([\w:-]+)\s*=\s*([^\s>]*)$/)

  if (unquotedValue) {
    const prefix = unquotedValue[2]
    return {
      kind: 'value',
      from: position - prefix.length,
      to: position,
      prefix,
      tagName,
      attributeName: unquotedValue[1],
      existingAttributes: existingAttributeNames(attributeSource),
    }
  }

  const attributeMatch = attributeSource.match(/([\w:-]*)$/)
  const prefix = attributeMatch?.[1] ?? ''
  const completedAttributeSource = prefix
    ? attributeSource.slice(0, -prefix.length)
    : attributeSource

  return {
    kind: 'attribute',
    from: position - prefix.length,
    to: position,
    prefix,
    tagName,
    attributeName: null,
    existingAttributes: existingAttributeNames(completedAttributeSource),
  }
}
