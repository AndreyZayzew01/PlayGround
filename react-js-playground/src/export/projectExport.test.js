import { describe, expect, it } from 'vitest'
import { createDefaultReactProject } from '../reactProject/defaultReactProject.js'
import {
  buildProjectExportFiles,
  getProjectArchiveName,
} from './projectExport.js'

describe('project export', () => {
  const project = {
    html: '<main>Hello</main>',
    css: 'main { color: tomato; }',
    javascript: "console.log('Hello')",
    reactProject: createDefaultReactProject(),
  }

  it('builds a standalone Web project with separate source files', () => {
    const files = buildProjectExportFiles(project, 'web')

    expect(Object.keys(files).sort()).toEqual([
      'index.html',
      'playground.json',
      'script.js',
      'styles.css',
    ])
    expect(JSON.parse(files['playground.json'])).toEqual({
      schemaVersion: 1,
      mode: 'web',
    })
    expect(files['index.html']).toContain('<main>Hello</main>')
    expect(files['index.html']).toContain('href="./styles.css"')
    expect(files['index.html']).toContain('src="./script.js"')
    expect(files['styles.css']).toBe(project.css)
    expect(files['script.js']).toBe(project.javascript)
  })

  it('builds a JavaScript practice project without Web editor markup or styles', () => {
    const files = buildProjectExportFiles(project, 'javascript')

    expect(Object.keys(files).sort()).toEqual([
      'index.html',
      'playground.json',
      'script.js',
    ])
    expect(JSON.parse(files['playground.json'])).toEqual({
      schemaVersion: 1,
      mode: 'javascript',
    })
    expect(files['index.html']).not.toContain(project.html)
    expect(files['index.html']).not.toContain('styles.css')
    expect(files['index.html']).toContain('src="./script.js"')
    expect(files['script.js']).toBe(project.javascript)
  })

  it('builds a runnable Vite React project and preserves virtual source files', () => {
    const files = buildProjectExportFiles(project, 'react')

    expect(files['src/main.jsx']).toBe(
      project.reactProject.files['src/main.jsx'].content,
    )
    expect(JSON.parse(files['playground.json'])).toEqual({
      schemaVersion: 1,
      mode: 'react',
    })
    expect(files['src/components/Counter.jsx']).toBe(
      project.reactProject.files['src/components/Counter.jsx'].content,
    )
    expect(files.src).toBeUndefined()
    expect(files['index.html']).toContain('<div id="root"></div>')
    expect(files['vite.config.js']).toContain('@vitejs/plugin-react')
    expect(JSON.parse(files['package.json'])).toMatchObject({
      private: true,
      scripts: {
        dev: 'vite',
        build: 'vite build',
      },
      dependencies: {
        react: expect.any(String),
        'react-dom': expect.any(String),
      },
    })
  })

  it.each([
    ['web', 'playground-web.zip'],
    ['javascript', 'playground-js.zip'],
    ['react', 'playground-react.zip'],
  ])('uses a stable archive name for %s mode', (mode, expected) => {
    expect(getProjectArchiveName(mode)).toBe(expected)
  })

  it('rejects unknown workspace modes', () => {
    expect(() => buildProjectExportFiles(project, 'unknown')).toThrow(
      'Unsupported workspace mode: unknown',
    )
  })
})
