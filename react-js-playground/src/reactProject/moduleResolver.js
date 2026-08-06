export const USER_RUNTIME_PACKAGES = new Set(['react', 'react-dom/client'])

const JAVASCRIPT_EXTENSIONS = ['.js', '.jsx']

const fileKind = (path) => (path.endsWith('.css') ? 'css' : 'javascript')

const isFile = (files, path) => files[path]?.type === 'file'

function normalizeRelativePath(importer, specifier) {
  const importerParts = importer.split('/')
  importerParts.pop()

  for (const part of specifier.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      importerParts.pop()
    } else {
      importerParts.push(part)
    }
  }

  const path = importerParts.join('/')
  return path === 'src' || path.startsWith('src/') ? path : null
}

export function resolveModuleSpecifier({ importer, specifier, files }) {
  if (!specifier.startsWith('.')) {
    if (USER_RUNTIME_PACKAGES.has(specifier)) {
      return { ok: true, id: specifier, kind: 'package' }
    }
    return {
      ok: false,
      code: 'react.unsupportedPackage',
      variables: { package: specifier },
    }
  }

  const basePath = normalizeRelativePath(importer, specifier)
  if (!basePath) {
    return {
      ok: false,
      code: 'react.rootEscape',
      variables: { specifier },
    }
  }

  const candidates = [
    basePath,
    ...JAVASCRIPT_EXTENSIONS.map((extension) => `${basePath}${extension}`),
    ...JAVASCRIPT_EXTENSIONS.map(
      (extension) => `${basePath}/index${extension}`,
    ),
  ]
  const id = candidates.find((candidate) => isFile(files, candidate))

  if (!id) {
    return {
      ok: false,
      code: 'react.missingModule',
      variables: { specifier },
    }
  }

  return { ok: true, id, kind: fileKind(id) }
}

function diagnosticForDependency(id, dependency, diagnostic) {
  const { ok: _ok, ...details } = diagnostic
  return {
    ...details,
    source: id,
    severity: 'error',
    ...(Number.isInteger(dependency.line) ? { line: dependency.line } : {}),
    ...(Number.isInteger(dependency.column)
      ? { column: dependency.column }
      : {}),
    ...(Number.isInteger(dependency.from) ? { from: dependency.from } : {}),
    ...(Number.isInteger(dependency.to) ? { to: dependency.to } : {}),
  }
}

export function buildDependencyGraph({ files, entryPath, inspectModule }) {
  const modules = []
  const styles = []
  const diagnostics = []
  const states = new Map()

  function visit(id, kind, incomingDependency) {
    const state = states.get(id)
    if (state === 'visited') return
    if (state === 'visiting') {
      if (kind === 'css' && incomingDependency) {
        diagnostics.push(
          diagnosticForDependency(incomingDependency.importer, incomingDependency, {
            code: 'react.circularCss',
            variables: { module: id },
          }),
        )
      }
      return
    }

    const node = files[id]
    if (node?.type !== 'file') {
      diagnostics.push({
        code: 'react.missingModule',
        source: id,
        severity: 'error',
        variables: { specifier: id },
      })
      return
    }

    states.set(id, 'visiting')
    if (kind === 'javascript') modules.push(id)

    const inspection = inspectModule({ id, source: node.content, kind }) ?? {}
    diagnostics.push(...(inspection.diagnostics ?? []))

    for (const dependency of inspection.dependencies ?? []) {
      const resolution = resolveModuleSpecifier({
        importer: id,
        specifier: dependency.specifier,
        files,
      })
      if (!resolution.ok) {
        diagnostics.push(diagnosticForDependency(id, dependency, resolution))
        continue
      }
      if (resolution.kind !== 'package') {
        visit(resolution.id, resolution.kind, { ...dependency, importer: id })
      }
    }

    states.set(id, 'visited')
    if (kind === 'css') styles.push(id)
  }

  visit(entryPath, 'javascript')
  return { modules, styles, diagnostics }
}
