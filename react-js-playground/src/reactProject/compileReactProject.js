import { REACT_ENTRY_PATH } from './defaultReactProject.js'
import { buildDependencyGraph, resolveModuleSpecifier } from './moduleResolver.js'
import { reactCompilerLoader } from './reactCompilerLoader.js'

const CSS_IMPORT_PATTERN = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]\s*\)?\s*;?/g

const errorMessage = (code) => ({
  'react.circularCss': 'Circular CSS import',
  'react.dynamicImport': 'Dynamic import is not supported',
  'react.missingModule': 'Imported module was not found',
  'react.rootEscape': 'Import escapes the project root',
  'react.syntax': 'Invalid JavaScript or JSX syntax',
  'react.unsupportedPackage': 'Package is not supported',
}[code] ?? 'React project compilation failed')

const withMessage = (diagnostic) => ({
  severity: 'error',
  message: errorMessage(diagnostic.code),
  ...diagnostic,
})

function syntaxDiagnostic(error, id, source) {
  const position = Number.isInteger(error.pos) ? error.pos : 0
  return withMessage({
    code: 'react.syntax',
    source: id,
    line: error.loc?.line ?? 1,
    column: (error.loc?.column ?? position) + 1,
    from: position,
    to: Math.min(source.length, position + 1),
  })
}

function sourceDependency(node) {
  return {
    specifier: node.value,
    line: node.loc.start.line,
    column: node.loc.start.column + 2,
    from: node.start + 1,
    to: node.end - 1,
  }
}

function inspectJavaScript(compiler, id, source) {
  let ast
  try {
    ast = compiler.transform(source, {
      ast: true,
      code: false,
      filename: id,
      parserOpts: {
        sourceType: 'module',
        plugins: ['jsx'],
      },
    }).ast
  } catch (error) {
    return { dependencies: [], diagnostics: [syntaxDiagnostic(error, id, source)] }
  }

  const dependencies = []
  const diagnostics = []
  const seen = new Set()

  function walk(value) {
    if (!value || typeof value !== 'object') return
    if (seen.has(value)) return
    seen.add(value)

    if (
      (value.type === 'ImportDeclaration' ||
        value.type === 'ExportNamedDeclaration' ||
        value.type === 'ExportAllDeclaration') &&
      value.source
    ) {
      dependencies.push(sourceDependency(value.source))
    }

    if (
      value.type === 'ImportExpression' ||
      (value.type === 'CallExpression' && value.callee?.type === 'Import')
    ) {
      diagnostics.push(withMessage({
        code: 'react.dynamicImport',
        source: id,
        line: value.loc.start.line,
        column: value.loc.start.column + 1,
        from: value.start,
        to: value.end,
      }))
    }

    for (const child of Object.values(value)) {
      if (Array.isArray(child)) child.forEach(walk)
      else walk(child)
    }
  }

  walk(ast.program)
  return { dependencies, diagnostics }
}

function inspectCss(id, source) {
  const dependencies = []

  for (const match of source.matchAll(CSS_IMPORT_PATTERN)) {
    const specifierOffset = match[0].indexOf(match[1])
    const from = match.index + specifierOffset
    const before = source.slice(0, from)
    const lines = before.split('\n')
    dependencies.push({
      specifier: match[1],
      line: lines.length,
      column: lines.at(-1).length,
      from: match.index,
      to: match.index + match[0].length - (match[0].endsWith(';') ? 1 : 0),
    })
  }

  return { id, dependencies, diagnostics: [] }
}

function dependencyMap(id, files, inspection) {
  return Object.fromEntries(
    inspection.dependencies.map(({ specifier }) => {
      const resolution = resolveModuleSpecifier({ importer: id, specifier, files })
      return [specifier, resolution.ok ? resolution.id : specifier]
    }),
  )
}

function compileModule(compiler, id, source) {
  return compiler.transform(source, {
    filename: id,
    presets: [
      ['env', { modules: 'commonjs' }],
      ['react', { runtime: 'automatic' }],
    ],
    sourceFileName: id,
    sourceMaps: 'inline',
  }).code
}

export async function compileReactProject(reactProject) {
  const files = reactProject?.files ?? {}
  const entry = reactProject?.entryPath ?? REACT_ENTRY_PATH
  const compiler = await reactCompilerLoader.load()
  const inspections = new Map()

  const inspectModule = ({ id, source, kind }) => {
    const inspection = kind === 'css'
      ? inspectCss(id, source)
      : inspectJavaScript(compiler, id, source)
    inspections.set(id, inspection)
    return inspection
  }

  const graph = buildDependencyGraph({ files, entryPath: entry, inspectModule })
  if (graph.diagnostics.length > 0) {
    return {
      ok: false,
      diagnostics: graph.diagnostics.map(withMessage),
    }
  }

  const modules = {}
  const sources = {}

  for (const id of graph.modules) {
    const source = files[id].content
    const code = compileModule(compiler, id, source)
    const dependencies = dependencyMap(id, files, inspections.get(id))
    const internalDependencies = []

    if (/require\(["']react\/jsx-runtime["']\)/.test(code)) {
      dependencies['react/jsx-runtime'] = 'react/jsx-runtime'
      internalDependencies.push('react/jsx-runtime')
    }

    modules[id] = { code, dependencies, internalDependencies }
    sources[id] = source
  }

  for (const id of graph.styles) sources[id] = files[id].content

  const css = graph.styles
    .map((id) => files[id].content.replace(CSS_IMPORT_PATTERN, '').trim())
    .filter(Boolean)
    .join('\n')

  return { ok: true, entry, modules, css, sources }
}
