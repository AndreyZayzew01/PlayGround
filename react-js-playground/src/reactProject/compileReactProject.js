import { REACT_ENTRY_PATH } from './defaultReactProject.js'
import { buildDependencyGraph, resolveModuleSpecifier } from './moduleResolver.js'
import { reactCompilerLoader } from './reactCompilerLoader.js'

const errorMessage = (code) => ({
  'react.circularCss': 'Circular CSS import',
  'react.dynamicImport': 'Dynamic import is not supported',
  'react.missingModule': 'Imported module was not found',
  'react.rootEscape': 'Import escapes the project root',
  'react.syntax': 'Invalid JavaScript or JSX syntax',
  'react.transform': 'JavaScript or JSX could not be transformed',
  'react.unsupportedExtension': 'File extension is not supported',
  'react.unsupportedPackage': 'Package is not supported',
}[code] ?? 'React project compilation failed')

const withMessage = (diagnostic) => ({
  severity: 'error',
  message: errorMessage(diagnostic.code),
  ...diagnostic,
})

function offsetForLocation(source, location) {
  const lines = source.split('\n')
  const lineIndex = Math.max(0, Math.min(lines.length - 1, location.line - 1))
  return lines
    .slice(0, lineIndex)
    .reduce((offset, line) => offset + line.length + 1, 0) +
    Math.max(0, location.column ?? 0)
}

function locationForOffset(source, offset) {
  const before = source.slice(0, offset)
  const lines = before.split('\n')
  return { line: lines.length, column: lines.at(-1).length }
}

function compilerDiagnostic(error, code, id, source) {
  const hasPosition = Number.isInteger(error.pos)
  const hasLocation =
    Number.isInteger(error.loc?.line) &&
    error.loc.line >= 1 &&
    Number.isInteger(error.loc?.column) &&
    error.loc.column >= 0
  const diagnostic = {
    code,
    source: id,
  }

  if (hasPosition || hasLocation) {
    const rawPosition = hasPosition
      ? error.pos
      : offsetForLocation(source, error.loc)
    const from = source.length > 0
      ? Math.max(0, Math.min(source.length - 1, rawPosition))
      : 0
    const location = hasLocation
      ? error.loc
      : locationForOffset(source, from)
    Object.assign(diagnostic, {
      line: location.line,
      column: location.column + 1,
      from,
      to: source.length > 0 ? Math.min(source.length, from + 1) : 0,
    })
  }

  return withMessage(diagnostic)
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

function staticRequireDependency(node) {
  if (node?.type === 'StringLiteral') return sourceDependency(node)
  if (
    node?.type !== 'TemplateLiteral' ||
    node.expressions.length > 0 ||
    node.quasis.length !== 1
  ) {
    return null
  }

  return {
    specifier: node.quasis[0].value.cooked ?? node.quasis[0].value.raw,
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
    return {
      dependencies: [],
      diagnostics: [compilerDiagnostic(error, 'react.syntax', id, source)],
    }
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

    const requireDependency =
      value.type === 'CallExpression' &&
      value.callee?.type === 'Identifier' &&
      value.callee.name === 'require' &&
      staticRequireDependency(value.arguments?.[0])
    if (requireDependency) dependencies.push(requireDependency)

    for (const child of Object.values(value)) {
      if (Array.isArray(child)) child.forEach(walk)
      else walk(child)
    }
  }

  walk(ast.program)
  return { dependencies, diagnostics }
}

function skipCssString(source, start) {
  const quote = source[start]
  let index = start + 1
  while (index < source.length) {
    if (source[index] === '\\') {
      index += 2
    } else if (source[index] === quote) {
      return index + 1
    } else {
      index += 1
    }
  }
  return source.length
}

function skipCssComment(source, start) {
  const end = source.indexOf('*/', start + 2)
  return end === -1 ? source.length : end + 2
}

function skipCssTrivia(source, start) {
  let index = start
  while (index < source.length) {
    if (/\s/.test(source[index])) {
      index += 1
    } else if (source.startsWith('/*', index)) {
      index = skipCssComment(source, index)
    } else {
      break
    }
  }
  return index
}

function parseCssImportTarget(source, start) {
  let index = skipCssTrivia(source, start)
  const quote = source[index]
  if (quote === "'" || quote === '"') {
    const end = skipCssString(source, index)
    if (end <= index + 1 || source[end - 1] !== quote) return null
    return {
      specifierStart: index + 1,
      specifierEnd: end - 1,
      next: end,
    }
  }

  if (source.slice(index, index + 3).toLowerCase() !== 'url') return null
  index = skipCssTrivia(source, index + 3)
  if (source[index] !== '(') return null
  index = skipCssTrivia(source, index + 1)

  if (source[index] === "'" || source[index] === '"') {
    const quoted = parseCssImportTarget(source, index)
    if (!quoted) return null
    const close = skipCssTrivia(source, quoted.next)
    if (source[close] !== ')') return null
    return { ...quoted, next: close + 1 }
  }

  const specifierStart = index
  while (
    index < source.length &&
    source[index] !== ')' &&
    !/\s/.test(source[index])
  ) {
    index += source[index] === '\\' ? 2 : 1
  }
  const specifierEnd = index
  index = skipCssTrivia(source, index)
  if (specifierEnd === specifierStart || source[index] !== ')') return null
  return { specifierStart, specifierEnd, next: index + 1 }
}

function endOfCssImport(source, start) {
  let index = start
  while (index < source.length) {
    if (source.startsWith('/*', index)) {
      index = skipCssComment(source, index)
    } else if (source[index] === "'" || source[index] === '"') {
      index = skipCssString(source, index)
    } else if (source[index] === ';') {
      return index + 1
    } else {
      index += 1
    }
  }
  return start
}

function scanCssImports(source) {
  const dependencies = []
  let index = 0

  while (index < source.length) {
    if (source.startsWith('/*', index)) {
      index = skipCssComment(source, index)
      continue
    }
    if (source[index] === "'" || source[index] === '"') {
      index = skipCssString(source, index)
      continue
    }
    if (
      source[index] !== '@' ||
      source.slice(index, index + 7).toLowerCase() !== '@import' ||
      /[\w-]/.test(source[index + 7] ?? '')
    ) {
      index += 1
      continue
    }

    const target = parseCssImportTarget(source, index + 7)
    const statementTo = target ? endOfCssImport(source, target.next) : index
    if (!target || statementTo === index) {
      index += 1
      continue
    }

    const before = source.slice(0, target.specifierStart)
    const lines = before.split('\n')
    dependencies.push({
      specifier: source.slice(target.specifierStart, target.specifierEnd),
      line: lines.length,
      column: lines.at(-1).length + 1,
      from: target.specifierStart,
      to: target.specifierEnd,
      statementFrom: index,
      statementTo,
    })
    index = statementTo
  }

  return dependencies
}

function inspectCss(id, source) {
  return { id, dependencies: scanCssImports(source), diagnostics: [] }
}

function removeCssImports(source, dependencies) {
  let result = ''
  let cursor = 0

  for (const dependency of dependencies) {
    result += source.slice(cursor, dependency.statementFrom)
    cursor = dependency.statementTo
  }
  return `${result}${source.slice(cursor)}`.trim()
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
    ast: true,
    filename: id,
    presets: [
      ['env', { modules: 'commonjs' }],
      ['react', { runtime: 'automatic' }],
    ],
    sourceFileName: id,
    sourceMaps: 'inline',
  })
}

function staticRequires(ast) {
  const specifiers = new Set()
  const seen = new Set()

  function walk(value) {
    if (!value || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (
      value.type === 'CallExpression' &&
      value.callee?.type === 'Identifier' &&
      value.callee.name === 'require' &&
      value.arguments?.[0]?.type === 'StringLiteral'
    ) {
      specifiers.add(value.arguments[0].value)
    }
    for (const child of Object.values(value)) {
      if (Array.isArray(child)) child.forEach(walk)
      else walk(child)
    }
  }

  walk(ast)
  return specifiers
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
    let transformed
    try {
      transformed = compileModule(compiler, id, source)
    } catch (error) {
      return {
        ok: false,
        diagnostics: [compilerDiagnostic(error, 'react.transform', id, source)],
      }
    }
    const code = transformed.code
    const dependencies = dependencyMap(id, files, inspections.get(id))
    const internalDependencies = []

    if (staticRequires(transformed.ast).has('react/jsx-runtime')) {
      dependencies['react/jsx-runtime'] = 'react/jsx-runtime'
      internalDependencies.push('react/jsx-runtime')
    }

    modules[id] = { code, dependencies, internalDependencies }
    sources[id] = source
  }

  for (const id of graph.styles) sources[id] = files[id].content

  const css = graph.styles
    .map((id) => removeCssImports(files[id].content, inspections.get(id).dependencies))
    .filter(Boolean)
    .join('\n')

  return { ok: true, entry, modules, css, sources }
}
