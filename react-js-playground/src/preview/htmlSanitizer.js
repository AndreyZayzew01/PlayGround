const UNSAFE_ELEMENTS = new Set([
  'applet',
  'base',
  'embed',
  'frame',
  'frameset',
  'iframe',
  'link',
  'math',
  'meta',
  'object',
  'svg',
])

const UNSAFE_ATTRIBUTES = new Set([
  'action',
  'formaction',
  'ping',
  'srcdoc',
])

const URL_ATTRIBUTES = new Set([
  'background',
  'cite',
  'href',
  'icon',
  'longdesc',
  'manifest',
  'poster',
  'profile',
  'src',
  'srcset',
  'usemap',
  'xlink:href',
])

const SAFE_URL_SCHEMES = new Set(['http', 'https', 'mailto', 'tel'])

function isUrlWhitespace(character) {
  const code = character.codePointAt(0)
  return (
    code <= 0x20 ||
    (code >= 0x7f && code <= 0x9f) ||
    code === 0xa0 ||
    code === 0x1680 ||
    (code >= 0x2000 && code <= 0x200a) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x202f ||
    code === 0x205f ||
    code === 0x3000
  )
}

function warning(code, message, variables) {
  return {
    source: 'html',
    severity: 'warning',
    code,
    ...(variables ? { variables } : {}),
    message,
    line: null,
    column: null,
  }
}

function isSafeUrl(value) {
  const normalized = [...value].filter((character) => !isUrlWhitespace(character)).join('')
  const scheme = normalized.match(/^([a-z][a-z\d+.-]*):/i)?.[1]?.toLowerCase()
  return !scheme || SAFE_URL_SCHEMES.has(scheme)
}

function isSafeUrlAttribute(name, value) {
  if (name !== 'srcset') return isSafeUrl(value)
  return value
    .split(',')
    .map((candidate) => candidate.trim())
    .filter(Boolean)
    .every((candidate) => isSafeUrl(candidate.split(/\s+/)[0]))
}

export function sanitizeHtml(source) {
  const document = new DOMParser().parseFromString(`<body>${source}</body>`, 'text/html')
  const warnings = []

  function sanitizeRoot(root) {
    for (const element of root.querySelectorAll('*')) {
      if (!root.contains(element)) continue
      const name = element.localName.toLowerCase()
      if (name === 'script') {
        warnings.push(warning(
          'html.scriptTag',
          'Script elements must be moved to the JavaScript editor',
        ))
        element.remove()
        continue
      }
      if (UNSAFE_ELEMENTS.has(name)) {
        warnings.push(warning(
          'html.unsafeElement',
          `Unsafe <${name}> element was removed`,
          { name },
        ))
        element.remove()
        continue
      }

      for (const attribute of [...element.attributes]) {
        const attributeName = attribute.name.toLowerCase()
        if (attributeName.startsWith('on')) {
          warnings.push(warning(
            'html.inlineHandler',
            `Inline handler ${attribute.name} must be moved to the JavaScript editor`,
            { name: attribute.name },
          ))
          element.removeAttribute(attribute.name)
          continue
        }
        if (UNSAFE_ATTRIBUTES.has(attributeName)) {
          warnings.push(warning(
            'html.unsafeAttribute',
            `Unsafe ${attribute.name} attribute was removed`,
            { name: attribute.name },
          ))
          element.removeAttribute(attribute.name)
          continue
        }
        if (
          !URL_ATTRIBUTES.has(attributeName) ||
          isSafeUrlAttribute(attributeName, attribute.value)
        ) {
          continue
        }
        warnings.push(warning(
          'html.unsafeUrl',
          `Unsafe URL in ${attribute.name} was removed`,
          { name: attribute.name },
        ))
        element.removeAttribute(attribute.name)
      }
    }

    for (const template of root.querySelectorAll('template')) {
      sanitizeRoot(template.content)
    }
  }

  sanitizeRoot(document.body)
  return { html: document.body.innerHTML, warnings }
}
