import { describe, expect, it } from 'vitest'
import { createDefaultReactProject } from './defaultReactProject.js'
import {
  DEFAULT_REACT_EXPLORER_WIDTH,
  DEFAULT_REACT_PREVIEW_WIDTH,
  DEFAULT_REACT_SPLIT_RATIO,
  normalizeReactProject,
  REACT_ENTRY_PATH,
} from './reactProjectModel.js'

describe('reactProjectModel', () => {
  it('creates the exact React starter workspace', () => {
    expect(createDefaultReactProject()).toMatchObject({
      files: {
        src: { type: 'folder' },
        'src/main.jsx': { type: 'file', content: expect.stringContaining('createRoot') },
        'src/App.jsx': { type: 'file', content: expect.stringContaining('Counter') },
        'src/components': { type: 'folder' },
        'src/components/Counter.jsx': {
          type: 'file',
          content: expect.stringContaining('useState'),
        },
        'src/styles.css': { type: 'file', content: expect.any(String) },
      },
      activeFile: 'src/components/Counter.jsx',
      openFiles: ['src/components/Counter.jsx', 'src/App.jsx'],
      expandedFolders: ['src', 'src/components'],
      explorerWidth: DEFAULT_REACT_EXPLORER_WIDTH,
      splitRatio: DEFAULT_REACT_SPLIT_RATIO,
      previewWidth: DEFAULT_REACT_PREVIEW_WIDTH,
    })
  })

  it('preserves valid React files while repairing invalid UI paths and dimensions', () => {
    const value = createDefaultReactProject()
    value.files['src/Keep.jsx'] = {
      type: 'file',
      content: 'export default function Keep() { return null }',
    }
    value.activeFile = 'src/missing.jsx'
    value.openFiles = ['src/missing.jsx', 'src/Keep.jsx', 'src']
    value.expandedFolders = ['src', 'src/missing', 'src/components']
    value.explorerWidth = Number.NaN
    value.splitRatio = 100
    value.previewWidth = 0

    const result = normalizeReactProject(value)

    expect(result).toEqual({
      project: {
        ...createDefaultReactProject(),
        files: value.files,
        activeFile: 'src/Keep.jsx',
        openFiles: ['src/Keep.jsx'],
        expandedFolders: ['src', 'src/components'],
      },
      recovered: true,
    })
    expect(result.project.files['src/Keep.jsx'].content).toContain('Keep')
  })

  it('atomically replaces a structurally invalid file map with the starter', () => {
    const value = createDefaultReactProject()
    value.files = {
      'src/App.jsx': { type: 'file', content: 'export default null' },
    }

    expect(normalizeReactProject(value)).toEqual({
      project: createDefaultReactProject(),
      recovered: true,
    })
  })

  it('exports the React entry path', () => {
    expect(REACT_ENTRY_PATH).toBe('src/main.jsx')
  })
})
