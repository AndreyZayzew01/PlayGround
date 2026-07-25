export function sanitizeHtml(source) {
  const document = new DOMParser().parseFromString(`<body>${source}</body>`, 'text/html')
  const warnings = []

  function sanitizeRoot(root) {
    for (const script of root.querySelectorAll('script')) {
      warnings.push({
        source: 'html',
        severity: 'warning',
        code: 'html.scriptTag',
        message: 'Script elements must be moved to the JavaScript editor',
        line: null,
        column: null,
      })
      script.remove()
    }

    for (const element of root.querySelectorAll('*')) {
      for (const attribute of [...element.attributes]) {
        if (!attribute.name.toLowerCase().startsWith('on')) continue
        warnings.push({
          source: 'html',
          severity: 'warning',
          code: 'html.inlineHandler',
          variables: { name: attribute.name },
          message: `Inline handler ${attribute.name} must be moved to the JavaScript editor`,
          line: null,
          column: null,
        })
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
