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
  const guard = `if (${guardIdentifier}()) { throw new Error('__PLAYGROUND_TIMEOUT__') }`
  if (node.body.type === 'BlockStatement') {
    output.appendLeft(node.body.start + 1, guard)
    return
  }
  output.appendLeft(node.body.start, `{${guard}`)
  output.appendRight(node.body.end, '}')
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
      return { code: '', syntaxDiagnostics: [syntaxDiagnostic(error)] }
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
    output.overwrite(
      finalNode.start,
      finalNode.end,
      `return (${source.slice(finalNode.expression.start, finalNode.expression.end)})`,
    )
  }

  return { code: output.toString(), syntaxDiagnostics: [] }
}
