import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

const viteConfigSource = readFileSync(resolve(process.cwd(), 'vite.config.js'), 'utf8')

describe('Vite React runner hosting', () => {
  it('serves module assets with CORS in the opaque-origin sandbox', () => {
    expect(viteConfigSource).toMatch(/server:\s*{\s*cors:\s*true\s*}/)
    expect(viteConfigSource).toMatch(/preview:\s*{\s*cors:\s*true\s*}/)
  })
})
