import { createDefaultProject } from './defaultProject.js'
import { detectLanguage } from '../i18n/i18n.js'

export const STORAGE_KEY = 'html-css-js-playground:v1'

const isProject = (value) =>
  value?.version === 1 &&
  typeof value.html === 'string' &&
  typeof value.css === 'string' &&
  typeof value.javascript === 'string' &&
  ['ru', 'en'].includes(value.language) &&
  typeof value.autoRun === 'boolean' &&
  ['html', 'css', 'javascript'].includes(value.activeEditor) &&
  Number.isFinite(value.splitRatio)

export function loadProject(storage, browserLanguage) {
  const language = detectLanguage(browserLanguage)
  const fallback = createDefaultProject(language)
  const raw = storage.getItem(STORAGE_KEY)
  if (raw === null) return { project: fallback, recovered: false }
  try {
    const saved = JSON.parse(raw)
    if (isProject(saved)) return { project: saved, recovered: false }
    storage.removeItem(STORAGE_KEY)
    return { project: fallback, recovered: true }
  } catch {
    storage.removeItem(STORAGE_KEY)
    return { project: fallback, recovered: true }
  }
}

export function saveProject(storage, project) {
  storage.setItem(STORAGE_KEY, JSON.stringify(project))
}
