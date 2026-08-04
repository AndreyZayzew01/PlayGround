import { beforeEach, describe, expect, it, vi } from 'vitest'

const loaderState = vi.hoisted(() => ({
  format: vi.fn(async (source) => `formatted:${source}`),
  standaloneReads: 0,
  standaloneFailures: 0,
  htmlReads: 0,
  htmlFailures: 0,
  postcssReads: 0,
  babelReads: 0,
  estreeReads: 0,
}))

vi.mock('prettier/standalone', () => ({
  get default() {
    loaderState.standaloneReads += 1
    if (loaderState.standaloneFailures > 0) {
      loaderState.standaloneFailures -= 1
      throw new Error('temporary standalone loader failure')
    }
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

vi.mock('prettier/plugins/postcss', () => ({
  get default() {
    loaderState.postcssReads += 1
    return { name: 'postcss-plugin' }
  },
}))

vi.mock('prettier/plugins/babel', () => ({
  get default() {
    loaderState.babelReads += 1
    return { name: 'babel-plugin' }
  },
}))

vi.mock('prettier/plugins/estree', () => ({
  get default() {
    loaderState.estreeReads += 1
    return { name: 'estree-plugin' }
  },
}))

async function freshFormatter() {
  vi.resetModules()
  return import('./formatSource.js')
}

describe('formatSource loading', () => {
  beforeEach(() => {
    loaderState.format.mockClear()
    loaderState.standaloneReads = 0
    loaderState.standaloneFailures = 0
    loaderState.htmlReads = 0
    loaderState.htmlFailures = 0
    loaderState.postcssReads = 0
    loaderState.babelReads = 0
    loaderState.estreeReads = 0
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

  it('shares standalone across concurrent language loads', async () => {
    const { formatSource: freshFormatSource } = await freshFormatter()

    await Promise.all([
      freshFormatSource('html', '<main>content</main>'),
      freshFormatSource('css', '.card{color:red}'),
      freshFormatSource('javascript', 'const value = 1'),
    ])

    expect(loaderState.standaloneReads).toBe(1)
    expect(loaderState.htmlReads).toBe(1)
    expect(loaderState.postcssReads).toBe(1)
    expect(loaderState.babelReads).toBe(1)
    expect(loaderState.estreeReads).toBe(1)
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

  it('retries the shared standalone loader after a failure', async () => {
    const { formatSource: freshFormatSource } = await freshFormatter()
    loaderState.standaloneFailures = 1

    await expect(freshFormatSource('html', '<main>first</main>'))
      .rejects.toThrow('temporary standalone loader failure')
    await expect(freshFormatSource('html', '<main>second</main>'))
      .resolves.toBe('formatted:<main>second</main>')

    expect(loaderState.standaloneReads).toBe(2)
  })
})
