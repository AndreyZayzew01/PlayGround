import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { describe, expect, it } from 'vitest'

const appCss = readFileSync(resolve(cwd(), 'src/App.css'), 'utf8')
const indexCss = readFileSync(resolve(cwd(), 'src/index.css'), 'utf8')

describe('responsive visual system', () => {
  it('uses the project ratio and three desktop editor columns', () => {
    expect(appCss).toMatch(/grid-template-rows:[^;]*var\(--editor-ratio\)/)
    expect(appCss).toMatch(
      /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
    )
    expect(appCss).toContain('.workspace-separator')
  })

  it('switches to active-editor tabs below 900px with touch-sized controls', () => {
    expect(appCss).toMatch(/@media\s*\(max-width:\s*899px\)/)
    expect(appCss).toMatch(
      /\.editor-grid__panel:not\(\.editor-grid__panel--active\)[^{]*\{[^}]*display:\s*none/,
    )
    expect(appCss).toMatch(/min-height:\s*44px/)
  })

  it('supports visible focus and reduced motion preferences', () => {
    expect(indexCss).toContain(':focus-visible')
    expect(appCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/)
  })
})
