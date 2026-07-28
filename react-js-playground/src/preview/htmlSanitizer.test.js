import { describe, expect, it } from 'vitest'
import { sanitizeHtml } from './htmlSanitizer.js'

describe('sanitizeHtml', () => {
  it('removes scripts and inline event handlers', () => {
    const result = sanitizeHtml('<button onclick="alert(1)">Hi</button><script>evil()</script>')
    expect(result.html).toBe('<button>Hi</button>')
    expect(result.warnings).toHaveLength(2)
    expect(result.warnings.every((item) => item.source === 'html')).toBe(true)
  })

  it('keeps ordinary markup', () => {
    expect(sanitizeHtml(
      '<div class="card" style="color: red"><a href="/docs">Docs</a><img src="https://example.com/image.png"><button class="primary">Open</button></div>',
    ).html).toBe(
      '<div class="card" style="color: red"><a href="/docs">Docs</a><img src="https://example.com/image.png"><button class="primary">Open</button></div>',
    )
  })

  it('removes executable content from nested templates', () => {
    const result = sanitizeHtml(
      '<template><template><script>evil()</script><button onclick="alert(1)">Hi</button></template></template>',
    )
    expect(result.html).toBe('<template><template><button>Hi</button></template></template>')
    expect(result.warnings).toHaveLength(2)
    expect(result.warnings.map((item) => item.code).sort())
      .toEqual(['html.inlineHandler', 'html.scriptTag'])
  })

  it.each([
    ['mixed case', 'JaVaScRiPt:alert(1)'],
    ['leading whitespace', ' \n\tjavascript:alert(1)'],
    ['encoded whitespace', 'java&#x0A;script:alert(1)'],
    ['encoded scheme', '&#x6a;&#x61;vascript:alert(1)'],
    ['legacy executable scheme', 'vbscript:alert(1)'],
  ])('removes a %s executable URL after HTML decoding', (_label, value) => {
    const result = sanitizeHtml(`<a href="${value}">Open</a><img src="${value}">`)

    expect(result.html).toBe('<a>Open</a><img>')
    expect(result.warnings.map((item) => item.code))
      .toEqual(['html.unsafeUrl', 'html.unsafeUrl'])
    expect(result.warnings.map((item) => item.variables?.name))
      .toEqual(['href', 'src'])
  })

  it('removes executable containers and foreign content as complete subtrees', () => {
    const result = sanitizeHtml(`
      <iframe srcdoc="&lt;script&gt;parent.postMessage('owned', '*')&lt;/script&gt;"></iframe>
      <object data="javascript:alert(1)"><p>fallback</p></object>
      <embed src="javascript:alert(1)">
      <svg><a href="javascript:alert(1)">SVG link</a></svg>
      <math><annotation-xml encoding="text/html"><script>evil()</script></annotation-xml></math>
      <p>Safe</p>
    `)

    expect(result.html).not.toMatch(/iframe|srcdoc|object|embed|svg|math|script/i)
    expect(result.html).toContain('<p>Safe</p>')
    expect(result.warnings.map((item) => item.code))
      .toEqual([
        'html.unsafeElement',
        'html.unsafeElement',
        'html.unsafeElement',
        'html.unsafeElement',
        'html.unsafeElement',
      ])
  })

  it('removes dangerous attributes recursively from template contents', () => {
    const result = sanitizeHtml(`
      <template>
        <template>
          <div srcdoc="&lt;script&gt;evil()&lt;/script&gt;"></div>
          <form action="/submit"><button formaction="/override">Send</button></form>
          <a href="javascript&#x3a;alert(1)">Unsafe</a>
          <a href="https://example.com">Safe</a>
        </template>
      </template>
    `)

    expect(result.html).toContain('<div></div>')
    expect(result.html).toContain('<form><button>Send</button></form>')
    expect(result.html).toContain('<a>Unsafe</a>')
    expect(result.html).toContain('<a href="https://example.com">Safe</a>')
    expect(result.html).not.toMatch(/srcdoc|action=|formaction|javascript/i)
    expect(result.warnings.map((item) => item.code))
      .toEqual([
        'html.unsafeAttribute',
        'html.unsafeAttribute',
        'html.unsafeAttribute',
        'html.unsafeUrl',
      ])
  })

  it('validates every URL candidate in srcset', () => {
    const unsafe = sanitizeHtml(
      '<img srcset="https://example.com/safe.png 1x, javascript:alert(1) 2x">',
    )
    const safe = sanitizeHtml(
      '<img srcset="/small.png 1x, https://example.com/large.png 2x">',
    )

    expect(unsafe.html).toBe('<img>')
    expect(unsafe.warnings).toEqual([
      expect.objectContaining({
        code: 'html.unsafeUrl',
        variables: { name: 'srcset' },
      }),
    ])
    expect(safe.html).toBe(
      '<img srcset="/small.png 1x, https://example.com/large.png 2x">',
    )
    expect(safe.warnings).toEqual([])
  })

  it.each([
    ['line feed entity', 'java&#x0A;script:alert(1) 1x'],
    ['tab entity', 'java&#x09;script:alert(1) 1x'],
    ['carriage return entity', 'java&#x0D;script:alert(1) 1x'],
    ['form feed entity', 'java&#x0C;script:alert(1) 1x'],
    ['NUL entity', 'java&#x00;script:alert(1) 1x'],
    ['C1 control entity', 'java&#x85;script:alert(1) 1x'],
    ['non-breaking space entity', 'java&#xA0;script:alert(1) 1x'],
    ['Unicode em space entity', 'java&#x2003;script:alert(1) 1x'],
  ])('removes srcset with %s inside an executable scheme', (_label, candidate) => {
    const result = sanitizeHtml(`<img srcset="${candidate}">`)

    expect(result.html).toBe('<img>')
    expect(result.warnings).toEqual([
      expect.objectContaining({
        code: 'html.unsafeUrl',
        variables: { name: 'srcset' },
      }),
    ])
  })

  it.each([
    [
      'first candidate',
      'java&#x0A;script:alert(1) 1x, https://example.com/safe.png 2x',
    ],
    [
      'second candidate',
      '/safe.png 1x, java&#x09;script:alert(1) 2x',
    ],
  ])('removes the whole srcset for an unsafe %s', (_label, value) => {
    const result = sanitizeHtml(`<img srcset="${value}">`)

    expect(result.html).toBe('<img>')
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toEqual(expect.objectContaining({
      code: 'html.unsafeUrl',
      variables: { name: 'srcset' },
    }))
  })

  it('keeps unambiguous relative and HTTPS srcset descriptors', () => {
    const value = [
      '/small.png 1x',
      'https://example.com/large.png 2x',
      'images/wide.png 100w',
    ].join(', ')
    const result = sanitizeHtml(`<img srcset="${value}">`)

    expect(result.html).toBe(`<img srcset="${value}">`)
    expect(result.warnings).toEqual([])
  })
})
