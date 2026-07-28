import { parse } from 'acorn'
import * as walk from 'acorn-walk'
import MagicString from 'magic-string'

function syntaxDiagnostic(error) {
  return {
    source: 'javascript',
    severity: 'error',
    message: error.message,
    line: error.loc?.line ?? null,
    column: error.loc?.column ?? null,
    from: Number.isInteger(error.pos) ? error.pos : null,
    to: Number.isInteger(error.pos) ? error.pos + 1 : null,
  }
}

function addLoopGuard(output, node, guardIdentifier) {
  const guard = `${guardIdentifier}();`
  if (node.body.type === 'BlockStatement') {
    output.appendLeft(node.body.start + 1, guard)
    return
  }
  output.appendLeft(node.body.start, `{${guard}`)
  output.appendRight(node.body.end, '}')
}

export function mapGeneratedPosition(positionMap, line, column) {
  if (
    !Array.isArray(positionMap) ||
    !Number.isInteger(line) ||
    !Number.isInteger(column) ||
    line < 1 ||
    column < 1
  ) {
    return { line, column }
  }

  const segments = positionMap[line - 1]
  if (!Array.isArray(segments) || segments.length === 0) {
    return { line, column }
  }

  const generatedColumn = column - 1
  let segment = segments[0]
  for (const candidate of segments) {
    if (candidate[0] > generatedColumn) break
    segment = candidate
  }
  if (segment.length < 4) return { line, column }

  const generatedDelta = Math.max(0, generatedColumn - segment[0])
  return {
    line: segment[2] + 1,
    column: segment[3] + generatedDelta + 1,
  }
}

export function instrumentJavaScript(source, guardIdentifier) {
  let ast
  try {
    ast = parse(source, {
      ecmaVersion: 'latest',
      sourceType: 'script',
      allowAwaitOutsideFunction: true,
      allowReturnOutsideFunction: true,
      locations: true,
    })
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        code: '',
        positionMap: [],
        syntaxDiagnostics: [syntaxDiagnostic(error)],
      }
    }
    throw error
  }

  const output = new MagicString(source)
  walk.simple(ast, {
    ForStatement: (node) => addLoopGuard(output, node, guardIdentifier),
    ForInStatement: (node) => addLoopGuard(output, node, guardIdentifier),
    ForOfStatement: (node) => addLoopGuard(output, node, guardIdentifier),
    WhileStatement: (node) => addLoopGuard(output, node, guardIdentifier),
    DoWhileStatement: (node) => addLoopGuard(output, node, guardIdentifier),
  })

  const finalNode = ast.body.at(-1)
  if (finalNode?.type === 'ExpressionStatement') {
    output.appendLeft(finalNode.expression.start, 'return (')
    output.appendRight(finalNode.expression.end, ')')
  }

  return {
    code: output.toString(),
    positionMap: output.generateDecodedMap({ hires: true }).mappings,
    syntaxDiagnostics: [],
  }
}
