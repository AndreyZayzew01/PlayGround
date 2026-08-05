import { describe, expect, it } from 'vitest'
import { createDefaultProject } from './defaultProject.js'
import { loadProject, saveProject, STORAGE_KEY } from './projectStorage.js'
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

  it('round-trips version 1 data', () => {
    const project = {
      ...createDefaultProject('en'),
      javascript: '2 + 3',
      autoFormat: true,
    }
    saveProject(window.localStorage, project)
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY))).toEqual(project)
    expect(loadProject(window.localStorage, 'en-US'))
      .toEqual({ project, recovered: false })
  })

  it('migrates a version 1 project without width settings', () => {
    const legacy = createDefaultProject('en')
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
    delete legacy.autoFormat
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy))

    const result = loadProject(window.localStorage, 'en-US')

    expect(result).toEqual({
      project: { ...legacy, autoFormat: false },
      recovered: false,
    })
  })

  it('migrates a project without a workspace mode to web mode', () => {
    const legacy = createDefaultProject('en')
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
