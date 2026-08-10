import { describe, expect, it } from 'vitest'
import { createProjectArchive } from '../export/projectArchive.js'
import { buildProjectExportFiles } from '../export/projectExport.js'
import { createDefaultProject } from '../project/defaultProject.js'
import { createDefaultReactProject } from '../reactProject/reactProjectModel.js'
import {
  importProjectArchive,
  ProjectImportError,
} from './projectImport.js'

function archive(files) {
  return createProjectArchive(files)
}

function forgeDeclaredZipSizes(bytes, declaredSize) {
  const forged = bytes.slice()
  const view = new DataView(forged.buffer, forged.byteOffset, forged.byteLength)
  for (let offset = 0; offset <= forged.byteLength - 28; offset += 1) {
    const signature = view.getUint32(offset, true)
    if (signature === 0x04034b50) view.setUint32(offset + 22, declaredSize, true)
    if (signature === 0x02014b50) view.setUint32(offset + 24, declaredSize, true)
  }
  return forged
}

describe('project ZIP import', () => {
  it('imports a manifest-based Web archive while preserving interface settings', () => {
    const current = {
      ...createDefaultProject('ru'),
      autoRun: false,
      autoFormat: true,
      splitRatio: 64,
    }
    const exported = buildProjectExportFiles({
      ...current,
      html: '<main>Импорт</main>',
      css: 'main { color: tomato; }',
      javascript: "console.log('imported')",
    }, 'web')

    const result = importProjectArchive(archive(exported), current)

    expect(result.summary).toEqual({
      mode: 'web',
      fileCount: 3,
      detectedBy: 'manifest',
    })
    expect(result.project).toMatchObject({
      language: 'ru',
      autoRun: false,
      autoFormat: true,
      splitRatio: 64,
      workspaceMode: 'web',
      activeEditor: 'html',
      html: '<main>Импорт</main>',
      css: 'main { color: tomato; }',
      javascript: "console.log('imported')",
    })
  })

  it('detects and imports a legacy JavaScript archive without a manifest', () => {
    const current = createDefaultProject('en')
    const result = importProjectArchive(archive({
      'index.html': '<!doctype html><script src="./script.js"></script>',
      'script.js': 'const answer = 42',
    }), current)

    expect(result.summary).toEqual({
      mode: 'javascript',
      fileCount: 1,
      detectedBy: 'structure',
    })
    expect(result.project.workspaceMode).toBe('javascript')
    expect(result.project.activeEditor).toBe('javascript')
    expect(result.project.javascript).toBe('const answer = 42')
    expect(result.project.html).toBe(current.html)
    expect(result.project.css).toBe(current.css)
  })

  it('detects a legacy React archive and rebuilds its virtual folders', () => {
    const current = {
      ...createDefaultProject('en'),
      reactProject: {
        ...createDefaultReactProject(),
        explorerWidth: 29,
        splitRatio: 63,
        previewWidth: 61,
      },
    }
    const result = importProjectArchive(archive({
      'package.json': '{"dependencies":{"react":"^19.0.0"}}',
      'src/main.jsx': "import App from './App.jsx'",
      'src/App.jsx': 'export default function App() { return <h1>Imported</h1> }',
      'src/components/Card.jsx': 'export default function Card() { return null }',
      'src/styles.css': '.app { color: rebeccapurple; }',
    }), current)

    expect(result.summary).toEqual({
      mode: 'react',
      fileCount: 4,
      detectedBy: 'structure',
    })
    expect(result.project.workspaceMode).toBe('react')
    expect(result.project.reactProject).toMatchObject({
      activeFile: 'src/App.jsx',
      openFiles: ['src/App.jsx'],
      explorerWidth: 29,
      splitRatio: 63,
      previewWidth: 61,
      files: {
        src: { type: 'folder' },
        'src/components': { type: 'folder' },
        'src/App.jsx': {
          type: 'file',
          content: 'export default function App() { return <h1>Imported</h1> }',
        },
      },
    })
  })

  it('imports a project stored inside one common ZIP root folder', () => {
    const current = createDefaultProject('en')
    const result = importProjectArchive(archive({
      'downloaded-project/playground.json': JSON.stringify({
        schemaVersion: 1,
        mode: 'react',
      }),
      'downloaded-project/src/main.jsx': "import App from './App.jsx'",
      'downloaded-project/src/App.jsx': 'export default function App() { return <h1>GitHub ZIP</h1> }',
    }), current)

    expect(result.summary).toEqual({
      mode: 'react',
      fileCount: 2,
      detectedBy: 'manifest',
    })
    expect(result.project.reactProject.files['src/App.jsx'].content)
      .toContain('GitHub ZIP')
  })

  it('rejects React archives with conflicting file and folder paths', () => {
    const current = createDefaultProject('en')

    expect(() => importProjectArchive(archive({
      'src/main.jsx': 'export default null',
      'src/utils.js': 'export const value = 1',
      'src/utils.js/nested.jsx': 'export default null',
    }), current)).toThrowError(
      expect.objectContaining({ code: 'pathConflict' }),
    )

    expect(() => importProjectArchive(archive({
      src: 'this is a file',
      'src/main.jsx': 'export default null',
    }), current)).toThrowError(
      expect.objectContaining({ code: 'pathConflict' }),
    )
  })

  it('rejects a manifest that does not match the archive structure', () => {
    const current = createDefaultProject('en')
    const files = buildProjectExportFiles(current, 'web')
    files['playground.json'] = JSON.stringify({
      schemaVersion: 1,
      mode: 'react',
    })

    expect(() => importProjectArchive(archive(files), current)).toThrowError(
      expect.objectContaining({ code: 'missingReactEntry' }),
    )
  })

  it('rejects unsafe archive paths', () => {
    const current = createDefaultProject('en')

    expect(() => importProjectArchive(archive({
      '../script.js': 'alert(1)',
      'index.html': '<main>Unsafe</main>',
    }), current)).toThrowError(
      expect.objectContaining({ code: 'unsafePath' }),
    )
  })

  it('rejects archives with too many files', () => {
    const current = createDefaultProject('en')
    const files = Object.fromEntries(
      Array.from({ length: 201 }, (_, index) => [`src/file-${index}.js`, '']),
    )

    expect(() => importProjectArchive(archive(files), current)).toThrowError(
      expect.objectContaining({ code: 'tooManyFiles' }),
    )
  })

  it('stops extraction when actual data exceeds a forged declared file size', () => {
    const current = createDefaultProject('en')
    const bytes = archive({
      'index.html': '<script src="./script.js"></script>',
      'script.js': 'x'.repeat((2 * 1024 * 1024) + 1),
    })

    expect(() => importProjectArchive(
      forgeDeclaredZipSizes(bytes, 1),
      current,
    )).toThrowError(expect.objectContaining({ code: 'fileTooLarge' }))
  })

  it.each([
    [new Uint8Array([1, 2, 3]), 'invalidArchive'],
    [archive({ 'notes.txt': 'hello' }), 'unsupportedProject'],
  ])('rejects invalid or unsupported archives', (bytes, code) => {
    const current = createDefaultProject('en')

    expect(() => importProjectArchive(bytes, current)).toThrowError(
      expect.objectContaining({ code }),
    )
  })

  it('exposes typed errors for localized UI handling', () => {
    const error = new ProjectImportError('invalidArchive')
    expect(error).toBeInstanceOf(Error)
    expect(error.code).toBe('invalidArchive')
  })
})
