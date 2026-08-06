import { describe, expect, it } from 'vitest'
import { createDefaultReactProject } from './defaultReactProject.js'
import { compileReactProject } from './compileReactProject.js'

const project = (sources, entryPath = 'src/main.jsx') => ({
  entryPath,
  files: {
    src: { type: 'folder' },
    ...Object.fromEntries(
      Object.entries(sources).map(([path, content]) => [
        path,
        { type: 'file', content },
      ]),
    ),
  },
})

describe('compileReactProject', () => {
  it('compiles the starter into CommonJS modules with normalized dependencies', async () => {
    const result = await compileReactProject(createDefaultReactProject())

    expect(result.ok).toBe(true)
    expect(result.entry).toBe('src/main.jsx')
    expect(Object.keys(result.modules)).toEqual([
      'src/main.jsx',
      'src/App.jsx',
      'src/components/Counter.jsx',
    ])
    expect(result.modules['src/main.jsx'].dependencies).toMatchObject({
      react: 'react',
      'react-dom/client': 'react-dom/client',
      './App.jsx': 'src/App.jsx',
      './styles.css': 'src/styles.css',
    })
    expect(result.modules['src/main.jsx'].code).toContain('require(')
    expect(result.modules['src/App.jsx'].code).toMatch(
      /exports(?:\.default|\["default"\])/,
    )
    expect(result.modules['src/App.jsx'].code).not.toMatch(/<main|import\s|export\s/)
    expect(result.sources['src/App.jsx']).toContain('export default function App')
    expect(result.css).toContain('.app {')
  })

  it('compiles default, namespace, named React imports, Hooks, and default exports', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': `import React from 'react'
import * as ReactNamespace from 'react'
import { useMemo, useState } from 'react'

export default function App() {
  const [value] = useState(2)
  return React.createElement('p', null, useMemo(() => value, [value]), ReactNamespace.version)
}`,
    }))

    expect(result.ok).toBe(true)
    expect(result.modules['src/main.jsx'].code).toContain('require("react")')
    expect(result.modules['src/main.jsx'].code).toMatch(
      /exports(?:\.default|\["default"\])/,
    )
    expect(result.modules['src/main.jsx'].dependencies).toEqual({ react: 'react' })
  })

  it('adds the compiler-generated JSX runtime as a private internal dependency', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': 'export default function App() { return <h1>Hello</h1> }',
    }))

    expect(result.ok).toBe(true)
    expect(result.modules['src/main.jsx'].code).toContain('react/jsx-runtime')
    expect(result.modules['src/main.jsx'].dependencies).toMatchObject({
      'react/jsx-runtime': 'react/jsx-runtime',
    })
    expect(result.modules['src/main.jsx'].internalDependencies).toEqual([
      'react/jsx-runtime',
    ])
  })

  it('rejects a user-authored import of the private JSX runtime', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "import { jsx } from 'react/jsx-runtime'\nexport default jsx('p', {})",
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        {
          code: 'react.unsupportedPackage',
          source: 'src/main.jsx',
          line: 1,
          column: 22,
          variables: { package: 'react/jsx-runtime' },
        },
      ],
    })
  })

  it('combines CSS once in deterministic dependency-first traversal order', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "import './base.css'\nimport './theme.css'\nexport default null",
      'src/base.css': "@import './reset.css';\n.base { color: black; }",
      'src/reset.css': '* { box-sizing: border-box; }',
      'src/theme.css': "@import './reset.css';\n.theme { color: rebeccapurple; }",
    }))

    expect(result.ok).toBe(true)
    expect(result.css).toBe(
      '* { box-sizing: border-box; }\n.base { color: black; }\n.theme { color: rebeccapurple; }',
    )
  })

  it('returns a positioned diagnostic for circular CSS imports', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "import './a.css'",
      'src/a.css': "@import './b.css';",
      'src/b.css': "@import './a.css';",
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.circularCss',
          source: 'src/b.css',
          line: 1,
          column: 9,
        }),
      ],
    })
  })

  it('rejects dynamic import with its source position and range', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "const lazy = import('./Lazy.jsx')\nexport default lazy",
      'src/Lazy.jsx': 'export default null',
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.dynamicImport',
          source: 'src/main.jsx',
          line: 1,
          column: 14,
          from: 13,
          to: 33,
        }),
      ],
    })
  })

  it('attaches source positions and ranges to missing imports', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "import Missing from './Missing.jsx'\nexport default Missing",
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.missingModule',
          source: 'src/main.jsx',
          line: 1,
          column: 22,
          from: 21,
          to: 34,
        }),
      ],
    })
  })

  it('attaches source positions and ranges to syntax diagnostics', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': 'export default function App( { return <main /> }',
    }))

    expect(result.ok).toBe(false)
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: 'react.syntax',
        source: 'src/main.jsx',
        line: expect.any(Number),
        column: expect.any(Number),
        from: expect.any(Number),
        to: expect.any(Number),
      }),
    ])
  })
})
