import {
  createDefaultReactProject,
  DEFAULT_REACT_EXPLORER_WIDTH,
  DEFAULT_REACT_PREVIEW_WIDTH,
  DEFAULT_REACT_SPLIT_RATIO,
  REACT_ENTRY_PATH,
} from './defaultReactProject.js'

export {
  createDefaultReactProject,
  DEFAULT_REACT_EXPLORER_WIDTH,
  DEFAULT_REACT_PREVIEW_WIDTH,
  DEFAULT_REACT_SPLIT_RATIO,
  REACT_ENTRY_PATH,
}

const isRecord = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const isValidPath = (path) =>
  typeof path === 'string' &&
  path.length > 0 &&
  !path.includes('\\') &&
  path.split('/').every((segment) => segment && segment !== '.' && segment !== '..')

function isStructurallyValidFileMap(files) {
  if (!isRecord(files) || files.src?.type !== 'folder') return false

  const entries = Object.entries(files)
  if (!entries.every(([path, node]) =>
    isValidPath(path) &&
    isRecord(node) &&
    (node.type === 'folder' || (node.type === 'file' && typeof node.content === 'string')),
  )) {
    return false
  }

  return entries.every(([path]) => {
    const parent = path.lastIndexOf('/')
    return parent === -1 || files[path.slice(0, parent)]?.type === 'folder'
  })
}

const normalizeDimension = (value, fallback) =>
  Number.isFinite(value) && value > 0 && value < 100 ? value : fallback

const uniquePaths = (value, isValid) =>
  Array.isArray(value)
    ? value.filter((path, index) => isValid(path) && value.indexOf(path) === index)
    : []

export function normalizeReactProject(value) {
  if (!isRecord(value) || !isStructurallyValidFileMap(value.files)) {
    return { project: createDefaultReactProject(), recovered: true }
  }

  const filePaths = Object.entries(value.files)
    .filter(([, node]) => node.type === 'file')
    .map(([path]) => path)
  const isFile = (path) => filePaths.includes(path)
  const isFolder = (path) => value.files[path]?.type === 'folder'
  let openFiles = uniquePaths(value.openFiles, isFile)
  const activeFile = isFile(value.activeFile)
    ? value.activeFile
    : openFiles[0] ?? filePaths[0] ?? null

  if (activeFile && !openFiles.includes(activeFile)) {
    openFiles = [activeFile, ...openFiles]
  }

  const project = {
    files: value.files,
    activeFile,
    openFiles,
    expandedFolders: uniquePaths(value.expandedFolders, isFolder),
    explorerWidth: normalizeDimension(
      value.explorerWidth,
      DEFAULT_REACT_EXPLORER_WIDTH,
    ),
    splitRatio: normalizeDimension(value.splitRatio, DEFAULT_REACT_SPLIT_RATIO),
    previewWidth: normalizeDimension(
      value.previewWidth,
      DEFAULT_REACT_PREVIEW_WIDTH,
    ),
  }

  const recovered =
    project.activeFile !== value.activeFile ||
    project.openFiles.length !== value.openFiles?.length ||
    project.openFiles.some((path, index) => path !== value.openFiles[index]) ||
    project.expandedFolders.length !== value.expandedFolders?.length ||
    project.expandedFolders.some((path, index) => path !== value.expandedFolders[index]) ||
    project.explorerWidth !== value.explorerWidth ||
    project.splitRatio !== value.splitRatio ||
    project.previewWidth !== value.previewWidth

  return { project, recovered }
}

export function ensureReactProject(project) {
  return project.reactProject
    ? project
    : { ...project, reactProject: createDefaultReactProject() }
}
