import { describe, expect, it } from 'vitest'
import { createDefaultProject } from './defaultProject.js'
import { loadProject, saveProject, STORAGE_KEY } from './projectStorage.js'
import { createDefaultReactProject } from '../reactProject/defaultReactProject.js'
import { ensureReactProject } from '../reactProject/reactProjectModel.js'
import {
  DEFAULT_EDITOR_WIDTHS,
  DEFAULT_PREVIEW_WIDTH,
} from '../layout/panelWidths.js'

describe('projectStorage', () => {
  it('returns a localized default for missing data', () => {
    const result = loadProject(window.localStorage, 'ru-RU')

    expect(result).toEqual({ project: createDefaultProject('ru'), recovered: false })
    expect(createDefaultProject('en').autoFormat).toBe(false)
    expect(result.project.html).toContain('Привет, Playground!')
    expect(result.project.html).toContain('Нажми меня')
    expect(result.project.javascript).toContain("console.log('Привет!')")
  })

  it('migrates version 1 data to version 2 without losing Web/JS fields', () => {
    const project = {
      ...createDefaultProject('en'),
      version: 1,
      reactProject: undefined,
      javascript: '2 + 3',
      autoFormat: true,
    }
    saveProject(window.localStorage, project)
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY))).toEqual(project)
    expect(loadProject(window.localStorage, 'en-US')).toEqual({
      project: {
        ...project,
        version: 2,
        reactProject: null,
      },
      recovered: false,
    })
  })

  it('creates the React starter only when React mode is first entered', () => {
    const migrated = loadProject(window.localStorage, 'en-US').project

    expect(migrated.reactProject).toBeNull()
    expect(ensureReactProject(migrated)).toEqual({
      ...migrated,
      reactProject: createDefaultReactProject(),
    })
  })

  it('round-trips valid version 2 React data', () => {
    const project = {
      version: 2,
      html: '<main>Web workspace</main>',
      css: 'main { color: rebeccapurple; }',
      javascript: 'console.log("JavaScript workspace")',
      language: 'ru',
      autoRun: true,
      autoFormat: false,
      workspaceMode: 'react',
      activeEditor: 'html',
      splitRatio: 55,
      editorWidths: [33.3, 33.3, 33.4],
      previewWidth: 65,
      reactProject: {
        ...createDefaultReactProject(),
        activeFile: 'src/App.jsx',
        openFiles: ['src/App.jsx', 'src/components/Counter.jsx'],
        expandedFolders: ['src'],
        explorerWidth: 25,
        splitRatio: 60,
        previewWidth: 70,
      },
    }
    saveProject(window.localStorage, project)

    expect(loadProject(window.localStorage, 'en-US')).toEqual({
      project,
      recovered: false,
    })
  })

  it('recovers only malformed nested React data while preserving Web/JS fields', () => {
    const saved = {
      ...createDefaultProject('en'),
      version: 2,
      html: '<main>Keep web data</main>',
      javascript: 'console.log("Keep JavaScript data")',
      workspaceMode: 'react',
      reactProject: {
        ...createDefaultReactProject(),
        files: { 'src/App.jsx': { type: 'file', content: 'export default null' } },
      },
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))

    expect(loadProject(window.localStorage, 'en-US')).toEqual({
      project: {
        ...saved,
        reactProject: createDefaultReactProject(),
      },
      recovered: true,
    })
  })

  it('repairs invalid nested React UI paths without dropping valid React files', () => {
    const reactProject = createDefaultReactProject()
    reactProject.files['src/Preserved.jsx'] = {
      type: 'file',
      content: 'export default function Preserved() { return null }',
    }
    reactProject.activeFile = 'src/missing.jsx'
    reactProject.openFiles = ['src/missing.jsx', 'src/Preserved.jsx']
    reactProject.expandedFolders = ['src', 'src/missing']
    const saved = { ...createDefaultProject('en'), version: 2, reactProject }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))

    const result = loadProject(window.localStorage, 'en-US')

    expect(result.recovered).toBe(true)
    expect(result.project.html).toBe(saved.html)
    expect(result.project.javascript).toBe(saved.javascript)
    expect(result.project.reactProject.files['src/Preserved.jsx']).toEqual(
      reactProject.files['src/Preserved.jsx'],
    )
    expect(result.project.reactProject.activeFile).toBe('src/Preserved.jsx')
    expect(result.project.reactProject.openFiles).toEqual(['src/Preserved.jsx'])
    expect(result.project.reactProject.expandedFolders).toEqual(['src'])
  })

  it('migrates a version 1 project without width settings', () => {
    const legacy = createDefaultProject('en')
    legacy.version = 1
    delete legacy.reactProject
    delete legacy.editorWidths
    delete legacy.previewWidth
    legacy.html = '<main>Keep me</main>'
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy))

    const result = loadProject(window.localStorage, 'en-US')

    expect(result.recovered).toBe(false)
    expect(result.project.html).toBe('<main>Keep me</main>')
    expect(result.project.editorWidths).toEqual(DEFAULT_EDITOR_WIDTHS)
    expect(result.project.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH)
  })

  it('migrates a version 1 project without an auto-format setting', () => {
    const legacy = createDefaultProject('en')
    legacy.version = 1
    delete legacy.reactProject
    delete legacy.autoFormat
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy))

    const result = loadProject(window.localStorage, 'en-US')

    expect(result).toEqual({
      project: {
        ...legacy,
        version: 2,
        autoFormat: false,
        reactProject: null,
      },
      recovered: false,
    })
  })

  it('migrates a project without a workspace mode to web mode', () => {
    const legacy = createDefaultProject('en')
    legacy.version = 1
    delete legacy.reactProject
    delete legacy.workspaceMode
    legacy.javascript = 'console.log(42)'
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy))

    const result = loadProject(window.localStorage, 'en-US')

    expect(result.recovered).toBe(false)
    expect(result.project.javascript).toBe('console.log(42)')
    expect(result.project.workspaceMode).toBe('web')
  })

  it('repairs an unknown workspace mode without discarding code', () => {
    const saved = {
      ...createDefaultProject('en'),
      workspaceMode: 'broken',
      html: '<main>Keep me</main>',
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))

    const result = loadProject(window.localStorage, 'en-US')

    expect(result.recovered).toBe(false)
    expect(result.project.html).toBe('<main>Keep me</main>')
    expect(result.project.workspaceMode).toBe('web')
  })

  it('repairs only damaged width settings', () => {
    const project = {
      ...createDefaultProject('en'),
      html: '<main>Keep me</main>',
      editorWidths: [Number.NaN, 40, 60],
      previewWidth: 140,
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project))

    const result = loadProject(window.localStorage, 'en-US')

    expect(result.recovered).toBe(false)
    expect(result.project.html).toBe('<main>Keep me</main>')
    expect(result.project.editorWidths).toEqual(DEFAULT_EDITOR_WIDTHS)
    expect(result.project.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH)
  })

  it.each([
    [-40, 30],
    [140, 75],
  ])('clamps a corrupted saved split ratio of %s to %s', (splitRatio, expected) => {
    const project = { ...createDefaultProject('en'), splitRatio }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project))

    expect(loadProject(window.localStorage, 'en-US')).toEqual({
      project: { ...project, splitRatio: expected },
      recovered: false,
    })
  })

  it('recovers from malformed data', () => {
    window.localStorage.setItem(STORAGE_KEY, '{bad json')
    expect(loadProject(window.localStorage, 'en-US'))
      .toEqual({ project: createDefaultProject('en'), recovered: true })
  })
})
