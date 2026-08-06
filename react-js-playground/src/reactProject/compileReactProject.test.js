import { describe, expect, it, vi } from 'vitest'
import { createDefaultReactProject } from './defaultReactProject.js'
import { compileReactProject } from './compileReactProject.js'
import { reactCompilerLoader } from './reactCompilerLoader.js'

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

  it('rejects a compiler-generated runtime from a third-party JSX import source', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': `/** @jsxImportSource preact */
export default <h1>Hello</h1>`,
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.unsupportedPackage',
          source: 'src/main.jsx',
          message: 'Package is not supported',
          variables: { package: 'preact/jsx-runtime' },
        }),
      ],
    })
    expect(result).not.toHaveProperty('modules')
  })

  it('allows the compiler-generated runtime from an explicit React JSX import source', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': `/** @jsxImportSource react */
export default <h1>Hello</h1>`,
    }))

    expect(result).toMatchObject({ ok: true })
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

  it('rejects a source require of the private JSX runtime as a user dependency', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': `const runtime = require('react/jsx-runtime')
export default runtime.jsx('p', {})`,
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.unsupportedPackage',
          source: 'src/main.jsx',
          line: 1,
          variables: { package: 'react/jsx-runtime' },
        }),
      ],
    })
    expect(result).not.toHaveProperty('modules')
  })

  it('rejects a static template-literal require of the private JSX runtime', async () => {
    const source = "const runtime = require(`react/jsx-runtime`)\nexport default runtime"
    const from = source.indexOf('react/jsx-runtime')
    const result = await compileReactProject(project({
      'src/main.jsx': source,
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.unsupportedPackage',
          source: 'src/main.jsx',
          line: 1,
          column: from + 1,
          from,
          to: from + 'react/jsx-runtime'.length,
          variables: { package: 'react/jsx-runtime' },
        }),
      ],
    })
    expect(result).not.toHaveProperty('modules')
  })

  it('rejects an optional require of the private JSX runtime', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': `const runtime = require?.('react/jsx-runtime')
export default runtime`,
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.unsupportedPackage',
          source: 'src/main.jsx',
          variables: { package: 'react/jsx-runtime' },
        }),
      ],
    })
    expect(result).not.toHaveProperty('modules')
  })

  it('resolves an optional require through the normal dependency graph', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': `const dependency = require?.('./dependency.js')
export default dependency`,
      'src/dependency.js': 'export default 42',
    }))

    expect(result).toMatchObject({ ok: true })
    expect(Object.keys(result.modules)).toEqual([
      'src/main.jsx',
      'src/dependency.js',
    ])
    expect(result.modules['src/main.jsx'].dependencies).toMatchObject({
      './dependency.js': 'src/dependency.js',
    })
  })

  it.each([
    ["(0, require)('react/jsx-runtime')", 'indirect require'],
    ["require.call(null, 'react/jsx-runtime')", 'require.call'],
    ["require.apply(null, ['react/jsx-runtime'])", 'require.apply'],
  ])('rejects unsupported global require usage: %s', async (expression) => {
    const result = await compileReactProject(project({
      'src/main.jsx': `export default ${expression}`,
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.unsupportedRequire',
          source: 'src/main.jsx',
          message: 'Require usage is not supported',
        }),
      ],
    })
    expect(result).not.toHaveProperty('modules')
  })

  it('resolves a statically concatenated require through the user allowlist', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "export default require('react' + '/jsx-runtime')",
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.unsupportedPackage',
          source: 'src/main.jsx',
          variables: { package: 'react/jsx-runtime' },
        }),
      ],
    })
    expect(result).not.toHaveProperty('modules')
  })

  it('does not inspect or mark a locally shadowed require as internal', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': `export default function load(require) {
  return require('react/jsx-runtime')
}`,
    }))

    expect(result).toMatchObject({ ok: true })
    expect(result.modules['src/main.jsx'].dependencies).not.toHaveProperty(
      'react/jsx-runtime',
    )
    expect(result.modules['src/main.jsx'].internalDependencies).toEqual([])
  })

  it('does not mark JSX runtime text inside an ordinary string as internal', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': `export default "require('react/jsx-runtime')"`,
    }))

    expect(result).toMatchObject({ ok: true })
    expect(result.modules['src/main.jsx'].dependencies).not.toHaveProperty(
      'react/jsx-runtime',
    )
    expect(result.modules['src/main.jsx'].internalDependencies).toEqual([])
  })

  it('returns a diagnostic when the transform rejects parser-valid JSX', async () => {
    await expect(
      compileReactProject(project({
        'src/main.jsx': 'export default function Icon() { return <svg:path /> }',
      })),
    ).resolves.toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.transform',
          source: 'src/main.jsx',
        }),
      ],
    })
  })

  it('omits positions when a transform error has no source mapping', async () => {
    const compiler = await reactCompilerLoader.load()
    const positionlessError = new Error('Transform failed without a location')
    const compilerWithoutLocation = new Proxy(compiler, {
      get(target, property, receiver) {
        if (property !== 'transform') return Reflect.get(target, property, receiver)
        return (source, options) => {
          if (options.presets) throw positionlessError
          return target.transform(source, options)
        }
      },
    })
    const loadSpy = vi
      .spyOn(reactCompilerLoader, 'load')
      .mockResolvedValue(compilerWithoutLocation)

    let result
    try {
      result = await compileReactProject(project({
        'src/main.jsx': 'export default <main />',
      }))
    } finally {
      loadSpy.mockRestore()
    }

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.transform',
          source: 'src/main.jsx',
          message: 'JavaScript or JSX could not be transformed',
        }),
      ],
    })
    expect(result.diagnostics[0]).not.toHaveProperty('line')
    expect(result.diagnostics[0]).not.toHaveProperty('column')
    expect(result.diagnostics[0]).not.toHaveProperty('from')
    expect(result.diagnostics[0]).not.toHaveProperty('to')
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

  it('resolves and removes unquoted url CSS imports', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "import './a.css'",
      'src/a.css': '@import url(./b.css);\n.a { color: red; }',
      'src/b.css': '.b { color: blue; }',
    }))

    expect(result).toMatchObject({ ok: true })
    expect(result.css).toBe(
      '.b { color: blue; }\n.a { color: red; }',
    )
    expect(result.css).not.toContain('@import')
  })

  it('rejects cycles formed by unquoted url CSS imports', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "import './a.css'",
      'src/a.css': '@import url(./b.css);',
      'src/b.css': '@import url(./a.css);',
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.circularCss',
          source: 'src/b.css',
        }),
      ],
    })
  })

  it('ignores CSS import text inside comments and ordinary strings', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "import './a.css'",
      'src/a.css': `/* @import url(./comment.css); */
.sample::before { content: "@import './string.css';"; }
@import url(./real.css);`,
      'src/real.css': '.real { display: block; }',
    }))

    expect(result).toMatchObject({ ok: true })
    expect(result.css).toContain('/* @import url(./comment.css); */')
    expect(result.css).toContain('content: "@import \'./string.css\';"')
    expect(result.css).toContain('.real { display: block; }')
    expect(result.css).not.toContain('@import url(./real.css)')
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
          column: 10,
        }),
      ],
    })
  })

  it('uses one-based columns for CSS dependency diagnostics', async () => {
    const result = await compileReactProject(project({
      'src/main.jsx': "import './a.css'",
      'src/a.css': "  @import './missing.css';",
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.missingModule',
          source: 'src/a.css',
          line: 1,
          column: 12,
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

  it('preserves a parser position at the end of the source', async () => {
    const source = 'export default ('
    const result = await compileReactProject(project({
      'src/main.jsx': source,
    }))

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [
        expect.objectContaining({
          code: 'react.syntax',
          source: 'src/main.jsx',
          from: source.length,
          to: source.length,
        }),
      ],
    })
  })
})
