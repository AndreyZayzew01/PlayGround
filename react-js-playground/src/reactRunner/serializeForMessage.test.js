import { describe, expect, it } from 'vitest'
import { serializeForMessage } from './serializeForMessage.js'

describe('serializeForMessage', () => {
  it('keeps transport-safe primitives and describes functions', () => {
    expect(serializeForMessage([undefined, 1n, Symbol('tag'), function named() {}]))
      .toEqual([undefined, 1n, '[Symbol(tag)]', '[Function named]'])
  })

  it('bounds depth, item count, and string length', () => {
    expect(serializeForMessage({ one: { two: { three: { four: { five: true } } } } }))
      .toEqual({ one: { two: { three: { four: '[Max Depth]' } } } })
    expect(serializeForMessage(Array.from({ length: 101 }, (_, index) => index)))
      .toEqual([...Array.from({ length: 99 }, (_, index) => index), '[... 2 more items]'])
    expect(serializeForMessage('a'.repeat(10001))).toBe(`${'a'.repeat(10000)}[... 1 more characters]`)
  })

  it('serializes circular, DOM, error, and hostile values without throwing', () => {
    const circular = {}
    circular.self = circular
    const hostile = {}
    Object.defineProperty(hostile, 'value', { enumerable: true, get() { throw new Error('nope') } })
    const node = document.createElement('section')
    node.id = 'sample'
    node.className = 'one two'

    expect(serializeForMessage({ circular, node, error: new Error('boom'), hostile })).toEqual({
      circular: { self: '[Circular]' },
      node: '<section#sample.one.two>',
      error: expect.objectContaining({ name: 'Error', message: 'boom' }),
      hostile: { value: '[Thrown: nope]' },
    })
  })
})
