import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it, vi } from 'vitest'
import {
  createProjectArchive,
  downloadProjectArchive,
} from './projectArchive.js'

describe('project archive', () => {
  it('creates a ZIP containing UTF-8 project files and nested paths', () => {
    const archive = createProjectArchive({
      'index.html': '<h1>Привет</h1>',
      'src/App.jsx': 'export default function App() {}',
    })

    const files = unzipSync(archive)
    expect(strFromU8(files['index.html'])).toBe('<h1>Привет</h1>')
    expect(strFromU8(files['src/App.jsx'])).toBe(
      'export default function App() {}',
    )
  })

  it('downloads the ZIP with the requested filename and releases its URL', () => {
    const anchor = {
      click: vi.fn(),
      remove: vi.fn(),
      href: '',
      download: '',
    }
    const documentRef = {
      createElement: vi.fn(() => anchor),
      body: { append: vi.fn() },
    }
    const urlApi = {
      createObjectURL: vi.fn(() => 'blob:playground-export'),
      revokeObjectURL: vi.fn(),
    }

    downloadProjectArchive(
      { 'script.js': 'console.log(1)' },
      'playground-js.zip',
      { documentRef, urlApi, BlobCtor: Blob },
    )

    expect(anchor.href).toBe('blob:playground-export')
    expect(anchor.download).toBe('playground-js.zip')
    expect(documentRef.body.append).toHaveBeenCalledWith(anchor)
    expect(anchor.click).toHaveBeenCalledOnce()
    expect(anchor.remove).toHaveBeenCalledOnce()
    expect(urlApi.revokeObjectURL).toHaveBeenCalledWith('blob:playground-export')
  })
})
