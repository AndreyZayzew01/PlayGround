const formatDefinitions = {
  html: {
    parser: 'html',
    loadPlugins: async () => [
      normalizeModule(await import('prettier/plugins/html')),
    ],
  },
  css: {
    parser: 'css',
    loadPlugins: async () => [
      normalizeModule(await import('prettier/plugins/postcss')),
    ],
  },
  javascript: {
    parser: 'babel',
    loadPlugins: async () => {
      const [babel, estree] = await Promise.all([
        import('prettier/plugins/babel'),
        import('prettier/plugins/estree'),
      ])
      return [normalizeModule(babel), normalizeModule(estree)]
    },
  },
}

let prettierPromise = null
const runtimePromises = new Map()

function normalizeModule(module) {
  return module.default ?? module
}

function loadPrettier() {
  if (prettierPromise) return prettierPromise

  const pending = import('prettier/standalone')
    .then(normalizeModule)
    .catch((error) => {
      if (prettierPromise === pending) prettierPromise = null
      throw error
    })
  prettierPromise = pending
  return pending
}

function loadRuntime(language) {
  const definition = formatDefinitions[language]
  if (!definition) {
    return Promise.reject(
      new Error(`Unsupported formatter language: ${language}`),
    )
  }
  if (runtimePromises.has(language)) return runtimePromises.get(language)

  const pending = Promise.all([
    loadPrettier(),
    definition.loadPlugins(),
  ])
    .then(([prettier, plugins]) => ({
      prettier,
      parser: definition.parser,
      plugins,
    }))
    .catch((error) => {
      if (runtimePromises.get(language) === pending) {
        runtimePromises.delete(language)
      }
      throw error
    })
  runtimePromises.set(language, pending)
  return pending
}

export async function formatSource(language, source) {
  if (!source.trim()) return source

  const { prettier, parser, plugins } = await loadRuntime(language)
  return prettier.format(source, {
    parser,
    plugins,
    semi: false,
    singleQuote: true,
  })
}

export function languageForReactPath(path) {
  return path.endsWith('.css') ? 'css' : 'javascript'
}

export function formatReactFile(path, content) {
  return formatSource(languageForReactPath(path), content)
}
