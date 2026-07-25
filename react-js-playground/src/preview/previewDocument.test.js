import { describe, expect, it } from 'vitest'
import { PREVIEW_DOCUMENT } from './previewDocument.js'

describe('PREVIEW_DOCUMENT', () => {
  it('contains only the controlled bootstrap contract', () => {
    expect(PREVIEW_DOCUMENT).toContain('<!doctype html>')
    expect(PREVIEW_DOCUMENT).toContain('<style id="playground-style"></style>')
    expect(PREVIEW_DOCUMENT).toContain("type: 'ready'")
    expect(PREVIEW_DOCUMENT).toContain('new AsyncFunction')
    expect(PREVIEW_DOCUMENT).not.toContain('userHtml')
    expect(PREVIEW_DOCUMENT).not.toContain('userCss')
    expect(PREVIEW_DOCUMENT).not.toContain('userJavascript')
  })

  it('accepts one parent run and installs its HTML and CSS', () => {
    expect(PREVIEW_DOCUMENT).toContain('event.source !== parent')
    expect(PREVIEW_DOCUMENT).toContain("data.type === 'run'")
    expect(PREVIEW_DOCUMENT).toContain('hasAcceptedRun')
    expect(PREVIEW_DOCUMENT).toContain("window.removeEventListener('message', acceptRun)")
    expect(PREVIEW_DOCUMENT).toContain('document.body.innerHTML = payload.html')
    expect(PREVIEW_DOCUMENT).toContain('style.textContent = payload.css')
  })

  it('captures console and global failures', () => {
    for (const level of ['log', 'info', 'warn', 'error']) {
      expect(PREVIEW_DOCUMENT).toContain(`'${level}'`)
    }
    expect(PREVIEW_DOCUMENT).toContain("window.addEventListener('error'")
    expect(PREVIEW_DOCUMENT).toContain("window.addEventListener('unhandledrejection'")
    expect(PREVIEW_DOCUMENT).toContain("'runtime-error'")
    expect(PREVIEW_DOCUMENT).toContain("'unhandled-rejection'")
  })

  it('bounds serialization and labels unsafe values', () => {
    expect(PREVIEW_DOCUMENT).toContain('MAX_DEPTH = 4')
    expect(PREVIEW_DOCUMENT).toContain('MAX_ITEMS = 100')
    expect(PREVIEW_DOCUMENT).toContain("'[Circular]'")
    expect(PREVIEW_DOCUMENT).toContain('`[Function ${value.name || \'anonymous\'}]`')
    expect(PREVIEW_DOCUMENT).toContain('describeNode(value)')
  })

  it('runs instrumented JavaScript with a deadline and reports completion', () => {
    expect(PREVIEW_DOCUMENT).toContain(
      'const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor',
    )
    expect(PREVIEW_DOCUMENT).toContain(
      'const deadline = performance.now() + payload.timeoutMs',
    )
    expect(PREVIEW_DOCUMENT).toContain(
      'const guard = () => performance.now() > deadline',
    )
    expect(PREVIEW_DOCUMENT).toContain('payload.guardIdentifier')
    expect(PREVIEW_DOCUMENT).toContain('"use strict";\\n${payload.javascript}\\n//# sourceURL=playground-user.js')
    expect(PREVIEW_DOCUMENT).toContain("post('result'")
    expect(PREVIEW_DOCUMENT).toContain("post('complete')")
  })

  it('converts timeout failures without exposing the guard identifier', () => {
    expect(PREVIEW_DOCUMENT).toContain("error?.message === '__PLAYGROUND_TIMEOUT__'")
    expect(PREVIEW_DOCUMENT).toContain("name: 'TimeoutError'")
    expect(PREVIEW_DOCUMENT).toContain("message: '__PLAYGROUND_TIMEOUT__'")
    expect(PREVIEW_DOCUMENT).toContain('stack: null')
    expect(PREVIEW_DOCUMENT).not.toContain('guardIdentifier: payload.guardIdentifier')
  })
})
