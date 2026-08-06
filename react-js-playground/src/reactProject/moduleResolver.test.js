import { describe, expect, it } from 'vitest'
import {
  USER_RUNTIME_PACKAGES,
  buildDependencyGraph,
  resolveModuleSpecifier,
} from './moduleResolver.js'

const file = (content = '') => ({ type: 'file', content })

const files = {
  src: { type: 'folder' },
  'src/App.jsx': file(),
  'src/exact.js': file(),
  'src/Counter.jsx': file(),
  'src/components': { type: 'folder' },
  'src/components/index.js': file(),
  'src/views': { type: 'folder' },
  'src/views/index.jsx': file(),
  'src/styles.css': file(),
}

describe('resolveModuleSpecifier', () => {
  it.each([
    ['./exact.js', 'src/exact.js', 'javascript'],
    ['./Counter', 'src/Counter.jsx', 'javascript'],
    ['./components', 'src/components/index.js', 'javascript'],
    ['./views', 'src/views/index.jsx', 'javascript'],
    ['./styles.css', 'src/styles.css', 'css'],
  ])('resolves %s to %s', (specifier, id, kind) => {
    expect(
      resolveModuleSpecifier({ importer: 'src/App.jsx', specifier, files }),
    ).toEqual({ ok: true, id, kind })
  })

  it('allows only the public user runtime packages', () => {
    expect(USER_RUNTIME_PACKAGES).toEqual(
      new Set(['react', 'react-dom/client']),
    )
    expect(
      resolveModuleSpecifier({ importer: 'src/App.jsx', specifier: 'react', files }),
    ).toEqual({ ok: true, id: 'react', kind: 'package' })
  })

  it('rejects unsupported bare packages including the private JSX runtime', () => {
    expect(
      resolveModuleSpecifier({ importer: 'src/App.jsx', specifier: 'redux', files }),
    ).toEqual({
      ok: false,
      code: 'react.unsupportedPackage',
      variables: { package: 'redux' },
    })
    expect(
      resolveModuleSpecifier({
        importer: 'src/App.jsx',
        specifier: 'react/jsx-runtime',
        files,
      }),
    ).toEqual({
      ok: false,
      code: 'react.unsupportedPackage',
      variables: { package: 'react/jsx-runtime' },
    })
  })

  it('treats a leading-dot bare name as an unsupported package', () => {
    const dottedFiles = {
      ...files,
      'src/.foo.js': file('export default 1'),
    }

    expect(
      resolveModuleSpecifier({
        importer: 'src/App.jsx',
        specifier: '.foo',
        files: dottedFiles,
      }),
    ).toEqual({
      ok: false,
      code: 'react.unsupportedPackage',
      variables: { package: '.foo' },
    })
  })

  it('rejects paths that escape the project root', () => {
    expect(
      resolveModuleSpecifier({ importer: 'src/App.jsx', specifier: '../../secret', files }),
    ).toEqual({
      ok: false,
      code: 'react.rootEscape',
      variables: { specifier: '../../secret' },
    })
  })

  it('rejects traversal as soon as it leaves src even when it later re-enters', () => {
    const traversalFiles = {
      ...files,
      'src/deep': { type: 'folder' },
      'src/deep/App.jsx': file(),
      'src/inside.js': file(),
    }

    expect(
      resolveModuleSpecifier({
        importer: 'src/deep/App.jsx',
        specifier: '../../../src/inside.js',
        files: traversalFiles,
      }),
    ).toEqual({
      ok: false,
      code: 'react.rootEscape',
      variables: { specifier: '../../../src/inside.js' },
    })
    expect(
      resolveModuleSpecifier({
        importer: 'outside/App.jsx',
        specifier: '../src/inside.js',
        files: traversalFiles,
      }),
    ).toEqual({
      ok: false,
      code: 'react.rootEscape',
      variables: { specifier: '../src/inside.js' },
    })
  })

  it('uses exact-only resolution for supported explicit extensions', () => {
    const extensionFiles = {
      ...files,
      'src/odd.js.jsx': file(),
      'src/odd.js': { type: 'folder' },
      'src/odd.js/index.jsx': file(),
    }

    expect(
      resolveModuleSpecifier({
        importer: 'src/App.jsx',
        specifier: './odd.js',
        files: extensionFiles,
      }),
    ).toEqual({
      ok: false,
      code: 'react.missingModule',
      variables: { specifier: './odd.js' },
    })
  })

  it('rejects unsupported explicit extensions even when the file exists', () => {
    const extensionFiles = {
      ...files,
      'src/data.ts': file('export default 1'),
    }

    expect(
      resolveModuleSpecifier({
        importer: 'src/App.jsx',
        specifier: './data.ts',
        files: extensionFiles,
      }),
    ).toEqual({
      ok: false,
      code: 'react.unsupportedExtension',
      variables: { specifier: './data.ts' },
    })
  })

  it('reports missing relative modules', () => {
    expect(
      resolveModuleSpecifier({ importer: 'src/App.jsx', specifier: './Missing', files }),
    ).toEqual({
      ok: false,
      code: 'react.missingModule',
      variables: { specifier: './Missing' },
    })
  })
})

describe('buildDependencyGraph', () => {
  const inspectModule = ({ source, kind }) => {
    const pattern = kind === 'css'
      ? /@import\s+['"]([^'"]+)['"]/g
      : /import\s+(?:[^'"]+?\s+from\s+)?['"]([^'"]+)['"]/g
    return {
      dependencies: [...source.matchAll(pattern)].map((match) => ({
        specifier: match[1],
        from: match.index,
        to: match.index + match[0].length,
      })),
    }
  }

  it('walks reachable modules in deterministic depth-first order and accepts JS cycles', () => {
    const graphFiles = {
      src: { type: 'folder' },
      'src/main.jsx': file("import './a.js'\nimport './theme.css'"),
      'src/a.js': file("import './b.js'"),
      'src/b.js': file("import './a.js'"),
      'src/theme.css': file('body { color: tomato; }'),
      'src/unreachable.js': file(),
    }

    expect(
      buildDependencyGraph({
        files: graphFiles,
        entryPath: 'src/main.jsx',
        inspectModule,
      }),
    ).toEqual({
      modules: ['src/main.jsx', 'src/a.js', 'src/b.js'],
      styles: ['src/theme.css'],
      diagnostics: [],
    })
  })

  it('reports circular CSS imports with the source location', () => {
    const graphFiles = {
      src: { type: 'folder' },
      'src/main.jsx': file("import './a.css'"),
      'src/a.css': file("@import './b.css';"),
      'src/b.css': file("@import './a.css';"),
    }

    const result = buildDependencyGraph({
      files: graphFiles,
      entryPath: 'src/main.jsx',
      inspectModule,
    })

    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: 'react.circularCss',
        source: 'src/b.css',
        from: 0,
        to: 17,
      }),
    ])
  })
})
