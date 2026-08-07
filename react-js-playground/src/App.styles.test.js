import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { describe, expect, it } from 'vitest'

const appCss = readFileSync(resolve(cwd(), 'src/App.css'), 'utf8')
const indexCss = readFileSync(resolve(cwd(), 'src/index.css'), 'utf8')
const mobileCss = appCss.slice(
  appCss.indexOf('@media (max-width: 899px)'),
  appCss.indexOf('@media (max-width: 560px)'),
)

describe('responsive visual system', () => {
  it('gives the JavaScript-only editor one full-width row and column', () => {
    expect(appCss).toMatch(
      /\.editor-grid\.editor-grid--javascript\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)[^}]*row-gap:\s*0/,
    )
    expect(appCss).toMatch(
      /\.editor-grid--javascript \.editor-grid__panels--single\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/,
    )
  })

  it('expands output and hides preview controls in JavaScript mode', () => {
    expect(appCss).toMatch(
      /\.app-output\.app-output--javascript\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)[^}]*row-gap:\s*0/,
    )
    expect(appCss).toMatch(
      /\.app-output--javascript > \.preview-pane,\s*\.app-output--javascript > \.vertical-resize-handle\s*\{[^}]*display:\s*none/,
    )
  })

  it('uses the project ratio and resizable desktop panel columns', () => {
    expect(appCss).toMatch(/grid-template-rows:[^;]*var\(--editor-ratio\)/)
    expect(appCss).toMatch(
      /\.resizable-panel-group\s*\{[^}]*grid-template-columns:\s*var\(--panel-columns\)/,
    )
    expect(appCss).toMatch(
      /\.vertical-resize-handle\s*\{[^}]*cursor:\s*col-resize/,
    )
    expect(appCss).toMatch(
      /\.vertical-resize-handle:hover span,\s*\.vertical-resize-handle:focus-visible span\s*\{[^}]*background:\s*var\(--accent\)/,
    )
    expect(appCss).toMatch(
      /\.vertical-resize-handle span\s*\{[^}]*transition:[^}]*background-color/,
    )
    expect(appCss).toMatch(
      /\.editor-grid__panels \.vertical-resize-handle span\s*\{[^}]*width:\s*3px[^}]*height:\s*calc\(100%\s*-\s*24px\)[^}]*background:\s*var\(--text-muted\)/,
    )
    expect(appCss).toMatch(
      /\.editor-grid__panels \.vertical-resize-handle:hover span,\s*\.editor-grid__panels \.vertical-resize-handle:focus-visible span,\s*\.editor-grid__panels \.vertical-resize-handle--dragging span\s*\{[^}]*width:\s*5px[^}]*background:\s*var\(--accent\)/,
    )
    expect(appCss).toContain('.workspace-separator')
  })

  it('switches to active-editor tabs below 900px with touch-sized controls', () => {
    expect(appCss).toMatch(/@media\s*\(max-width:\s*899px\)/)
    expect(appCss).toMatch(
      /\.editor-grid__panel:not\(\.editor-grid__panel--active\)[^{]*\{[^}]*display:\s*none/,
    )
    expect(appCss).toMatch(/min-height:\s*44px/)
    expect(mobileCss).toMatch(
      /\.vertical-resize-handle\s*\{[^}]*display:\s*none/,
    )
    expect(mobileCss).toMatch(
      /\.editor-grid__panels\s*\{[^}]*grid-template-columns:\s*1fr/,
    )
    expect(mobileCss).toMatch(
      /\.editor-grid\s*\{[^}]*row-gap:\s*10px/,
    )
    expect(mobileCss).toMatch(
      /\.app-output\s*\{[^}]*grid-template-columns:\s*1fr/,
    )
    expect(mobileCss).toMatch(
      /\.app-output\s*\{[^}]*row-gap:\s*10px/,
    )
  })

  it('keeps the mobile editor row directly controlled by the split ratio', () => {
    expect(mobileCss).toMatch(
      /\.app-main\s*\{[^}]*grid-template-rows:\s*var\(--editor-ratio\)\s+44px\s+minmax\(540px,\s*auto\)/,
    )
    expect(mobileCss).not.toMatch(
      /grid-template-rows:\s*minmax\([^,]+,\s*var\(--editor-ratio\)\)/,
    )
  })

  it('keeps mobile editor actions and the separator touch-sized', () => {
    expect(mobileCss).toMatch(
      /\.editor-grid__panel\s*>\s*header button\s*\{[^}]*min-height:\s*44px/,
    )
    expect(mobileCss).toMatch(
      /\.workspace-separator\s*\{[^}]*min-height:\s*44px/,
    )
    expect(mobileCss).not.toMatch(/\.workspace-separator::before\s*\{/)
    expect(appCss).toMatch(
      /\.workspace-separator span\s*\{[^}]*height:\s*4px/,
    )
  })

  it('turns the React Files tree into a touch-sized drawer below 900px', () => {
    expect(mobileCss).toMatch(
      /\.react-workspace__editor-group\s*\{[^}]*grid-template-columns:\s*1fr/,
    )
    expect(mobileCss).toMatch(
      /\.react-workspace__editor-group > \.vertical-resize-handle,[\s\S]*?\{[^}]*display:\s*none/,
    )
    expect(mobileCss).toMatch(
      /\.react-workspace > \.workspace-separator,[\s\S]*?\{[^}]*display:\s*none/,
    )
    expect(mobileCss).toMatch(
      /\.react-files-drawer\s*\{[^}]*position:\s*fixed/,
    )
    expect(mobileCss).toMatch(
      /\.react-files-drawer:not\(\.react-files-drawer--open\)\s*\{[^}]*display:\s*none/,
    )
    expect(mobileCss).toMatch(
      /\.react-workspace__output-group\s*\{[^}]*grid-template-columns:\s*1fr[^}]*grid-template-rows:\s*minmax\(300px,\s*1\.2fr\)\s+minmax\(220px,\s*0\.8fr\)/,
    )
    expect(mobileCss).toMatch(
      /\.react-files-toggle\s*\{[^}]*min-height:\s*44px/,
    )
  })

  it('supports visible focus and reduced motion preferences', () => {
    expect(indexCss).toContain(':focus-visible')
    expect(appCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/)
  })

  it('defines complete light and dark theme tokens', () => {
    expect(appCss).toContain(":root[data-theme='light']")
    expect(appCss).toContain('--surface-root: #f4f6fb')
    expect(appCss).toContain('--text-main: #172033')
    expect(appCss).toContain('--preview-canvas: #ffffff')
    expect(indexCss).toContain('color-scheme: dark')
    expect(indexCss).toContain(":root[data-theme='light']")
  })

  it('keeps the settings dropdown inside a narrow viewport', () => {
    const narrowCss = appCss.slice(appCss.indexOf('@media (max-width: 560px)'))

    expect(narrowCss).toMatch(
      /\.settings-popover\s*\{[^}]*position:\s*static/,
    )
    expect(narrowCss).toMatch(
      /\.settings-popover__panel\s*\{[^}]*right:\s*12px[^}]*left:\s*12px[^}]*width:\s*auto/,
    )
  })

  it('stretches React editor and output groups to their resizable rows', () => {
    expect(appCss).toMatch(
      /\.react-workspace__top,\s*\.react-workspace__bottom\s*\{[^}]*display:\s*grid[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)[^}]*overflow:\s*hidden/,
    )
    expect(appCss).toMatch(
      /\.react-workspace__editor-group,\s*\.react-workspace__output-group\s*\{[^}]*height:\s*100%/,
    )
  })
})
