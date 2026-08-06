import { describe, expect, it, vi } from 'vitest'
import { createReactCompilerLoader } from './reactCompilerLoader.js'

describe('createReactCompilerLoader', () => {
  it('shares one in-flight compiler import and unwraps the default export', async () => {
    const compiler = { transform: vi.fn() }
    const importer = vi.fn(async () => ({ default: compiler }))
    const loader = createReactCompilerLoader(importer)

    const [first, second] = await Promise.all([loader.load(), loader.load()])

    expect(importer).toHaveBeenCalledOnce()
    expect(first).toBe(compiler)
    expect(second).toBe(compiler)
  })

  it('clears a rejected import so a later load can retry', async () => {
    const compiler = { transform: vi.fn() }
    const importer = vi
      .fn()
      .mockRejectedValueOnce(new Error('network failure'))
      .mockResolvedValueOnce({ default: compiler })
    const loader = createReactCompilerLoader(importer)

    await expect(loader.load()).rejects.toThrow('network failure')
    await expect(loader.load()).resolves.toBe(compiler)
    expect(importer).toHaveBeenCalledTimes(2)
  })
})
