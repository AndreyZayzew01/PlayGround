import { describe, expect, it } from 'vitest'
import { createDefaultProject } from './defaultProject.js'
import { loadProject, saveProject, STORAGE_KEY } from './projectStorage.js'

describe('projectStorage', () => {
  it('returns a localized default for missing data', () => {
    const result = loadProject(window.localStorage, 'ru-RU')

    expect(result).toEqual({ project: createDefaultProject('ru'), recovered: false })
    expect(result.project.html).toContain('Привет, Playground!')
    expect(result.project.html).toContain('Нажми меня')
    expect(result.project.javascript).toContain("console.log('Привет!')")
  })

  it('round-trips version 1 data', () => {
    const project = { ...createDefaultProject('en'), javascript: '2 + 3' }
    saveProject(window.localStorage, project)
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY))).toEqual(project)
    expect(loadProject(window.localStorage, 'en-US'))
      .toEqual({ project, recovered: false })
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
