export function createReactCompilerLoader(importCompiler) {
  let pending = null

  return {
    load() {
      pending ??= importCompiler()
        .then((module) => module.default ?? module)
        .catch((error) => {
          pending = null
          throw error
        })
      return pending
    },
  }
}

export const reactCompilerLoader = createReactCompilerLoader(
  () => import('@babel/standalone'),
)
