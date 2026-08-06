import { createDefaultProject } from './defaultProject.js'
import { detectLanguage } from '../i18n/i18n.js'
import {
  DEFAULT_EDITOR_WIDTHS,
  normalizePreviewWidth,
  normalizeWidths,
} from '../layout/panelWidths.js'
import { normalizeWorkspaceMode } from './workspaceMode.js'
import { normalizeReactProject } from '../reactProject/reactProjectModel.js'

export const STORAGE_KEY = 'html-css-js-playground:v1'
export const MIN_SPLIT_RATIO = 30
export const MAX_SPLIT_RATIO = 75

export function normalizeSplitRatio(value) {
  return Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, value))
}

const isProject = (value) =>
  (value?.version === 1 || value?.version === 2) &&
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
    if (isProject(saved)) {
      const reactResult = saved.reactProject == null
        ? { project: null, recovered: false }
        : normalizeReactProject(saved.reactProject)
      return {
        project: {
          ...saved,
          version: 2,
          autoFormat: saved.autoFormat === true,
          workspaceMode: normalizeWorkspaceMode(saved.workspaceMode),
          splitRatio: normalizeSplitRatio(saved.splitRatio),
          editorWidths: normalizeWidths(
            saved.editorWidths,
            DEFAULT_EDITOR_WIDTHS,
          ),
          previewWidth: normalizePreviewWidth(saved.previewWidth),
          reactProject: reactResult.project,
        },
        recovered: reactResult.recovered,
      }
    }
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
