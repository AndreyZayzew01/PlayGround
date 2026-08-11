const undefinedNamePattern = /^(?:ReferenceError:\s*)?([A-Za-z_$][\w$]*) is not defined$/

function stackLocation(stack, files) {
  if (typeof stack !== 'string') return null
  const paths = Object.keys(files)
    .filter((path) => files[path]?.type === 'file')
    .sort((left, right) => right.length - left.length)

  for (const path of paths) {
    const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = stack.match(new RegExp(`${escaped}:(\\d+):(\\d+)`))
    if (match) {
      return {
        source: path,
        line: Number(match[1]),
        column: Number(match[2]),
      }
    }
  }
  return null
}

function identifierLocation(name, project, preferredPaths) {
  const paths = [...new Set([
    ...preferredPaths,
    ...Object.keys(project.files),
  ])]
  const pattern = new RegExp(`\\b${name.replace(/[$]/g, '\\$&')}\\b`)

  for (const path of paths) {
    const source = project.files[path]?.content
    if (typeof source !== 'string') continue
    const match = pattern.exec(source)
    if (!match) continue

    const before = source.slice(0, match.index)
    const lines = before.split('\n')
    return {
      source: path,
      line: lines.length,
      column: lines.at(-1).length + 1,
      from: match.index,
      to: match.index + name.length,
    }
  }
  return null
}

export function createReactRuntimeDiagnostic(event, project) {
  const locatedFromStack = stackLocation(event.stack, project.files)
  const undefinedName = String(event.message ?? '').match(undefinedNamePattern)?.[1]
  const locatedIdentifier = undefinedName
    ? identifierLocation(undefinedName, project, [
        project.activeFile,
        locatedFromStack?.source,
        event.source,
      ])
    : null
  const location = locatedIdentifier ?? locatedFromStack

  return {
    ...event,
    ...(location ?? {}),
  }
}
