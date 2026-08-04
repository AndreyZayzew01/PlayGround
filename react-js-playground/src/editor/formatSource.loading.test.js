import { beforeEach, describe, expect, it, vi } from 'vitest'

const loaderState = vi.hoisted(() => ({
  format: vi.fn(async (source) => `formatted:${source}`),
  standaloneReads: 0,
  htmlReads: 0,
  htmlFailures: 0,
}))

vi.mock('prettier/standalone', () => ({
  get default() {
    loaderState.standaloneReads += 1
    return { format: loaderState.format }
  },
}))

vi.mock('prettier/plugins/html', () => ({
  get default() {
    loaderState.htmlReads += 1
    if (loaderState.htmlFailures > 0) {
      loaderState.htmlFailures -= 1
      throw new Error('temporary html loader failure')
    }
    return { name: 'html-plugin' }
  },
}))

vi.mock('prettier/plugins/postcss', () => ({ default: { name: 'postcss-plugin' } }))
vi.mock('prettier/plugins/babel', () => ({ default: { name: 'babel-plugin' } }))
vi.mock('prettier/plugins/estree', () => ({ default: { name: 'estree-plugin' } }))

async function freshFormatter() {
  vi.resetModules()
  return import('./formatSource.js')
}

describe('formatSource loading', () => {
  beforeEach(() => {
    loaderState.format.mockClear()
    loaderState.standaloneReads = 0
    loaderState.htmlReads = 0
    loaderState.htmlFailures = 0
  })

  it('does not load Prettier for blank source', async () => {
    const { formatSource: freshFormatSource } = await freshFormatter()

    await expect(freshFormatSource('html', '   ')).resolves.toBe('   ')
    expect(loaderState.standaloneReads).toBe(0)
    expect(loaderState.htmlReads).toBe(0)
  })

  it('reuses one runtime for sequential and concurrent formatting', async () => {
    const { formatSource: freshFormatSource } = await freshFormatter()

    await Promise.all([
      freshFormatSource('html', '<main>one</main>'),
      freshFormatSource('html', '<main>two</main>'),
    ])
    await freshFormatSource('html', '<main>three</main>')

    expect(loaderState.standaloneReads).toBe(1)
    expect(loaderState.htmlReads).toBe(1)
    expect(loaderState.format).toHaveBeenCalledTimes(3)
  })

  it('clears a failed runtime so the next call can retry', async () => {
    const { formatSource: freshFormatSource } = await freshFormatter()
    loaderState.htmlFailures = 1

    await expect(freshFormatSource('html', '<main>first</main>'))
      .rejects.toThrow('temporary html loader failure')
    await expect(freshFormatSource('html', '<main>second</main>'))
      .resolves.toBe('formatted:<main>second</main>')

    expect(loaderState.htmlReads).toBe(2)
  })
})
