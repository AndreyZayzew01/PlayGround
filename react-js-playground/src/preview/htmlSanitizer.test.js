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
    expect(sanitizeHtml('<main><h1>Hello</h1></main>').html)
      .toBe('<main><h1>Hello</h1></main>')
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
})
