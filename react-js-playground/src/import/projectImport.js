import { strFromU8, Unzip, UnzipInflate } from 'fflate'
import {
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_REACT,
  WORKSPACE_MODE_WEB,
} from '../project/workspaceMode.js'
import {
  PROJECT_MANIFEST_FILE,
  PROJECT_MANIFEST_VERSION,
} from '../projectTransfer/projectManifest.js'
import {
  createDefaultReactProject,
  REACT_ENTRY_PATH,
} from '../reactProject/reactProjectModel.js'

const MAX_ARCHIVE_BYTES = 5 * 1024 * 1024
const MAX_EXTRACTED_BYTES = 10 * 1024 * 1024
const MAX_FILE_BYTES = 2 * 1024 * 1024
const MAX_FILE_COUNT = 200
const ZIP_INPUT_CHUNK_BYTES = 1024
const supportedModes = new Set([
  WORKSPACE_MODE_WEB,
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_REACT,
])
const supportedReactFile = /\.(?:js|jsx|css)$/i

export class ProjectImportError extends Error {
  constructor(code) {
    super(code)
    this.name = 'ProjectImportError'
    this.code = code
  }
}

function fail(code) {
  throw new ProjectImportError(code)
}

function isSafeArchivePath(path) {
  if (
    typeof path !== 'string' ||
    path.length === 0 ||
    path.includes('\\') ||
    path.startsWith('/') ||
    /^[a-zA-Z]:/.test(path)
  ) {
    return false
  }

  const withoutTrailingSlash = path.endsWith('/') ? path.slice(0, -1) : path
  return withoutTrailingSlash.length > 0 && withoutTrailingSlash
    .split('/')
    .every((segment) => segment && segment !== '.' && segment !== '..')
}

function readArchive(archiveData) {
  const bytes = archiveData instanceof Uint8Array
    ? archiveData
    : new Uint8Array(archiveData)
  if (bytes.byteLength > MAX_ARCHIVE_BYTES) fail('archiveTooLarge')
  if (bytes.byteLength < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    fail('invalidArchive')
  }

  let fileCount = 0
  let extractedBytes = 0
  const unzipped = {}
  try {
    const unzipper = new Unzip((file) => {
      if (!isSafeArchivePath(file.name)) fail('unsafePath')
      if (file.name.endsWith('/')) return
      fileCount += 1
      if (fileCount > MAX_FILE_COUNT) fail('tooManyFiles')
      if (file.originalSize > MAX_FILE_BYTES) fail('fileTooLarge')

      const chunks = []
      let fileBytes = 0
      file.ondata = (error, chunk, final) => {
        if (error) throw error
        fileBytes += chunk.byteLength
        extractedBytes += chunk.byteLength
        if (fileBytes > MAX_FILE_BYTES) fail('fileTooLarge')
        if (extractedBytes > MAX_EXTRACTED_BYTES) fail('archiveTooLarge')
        chunks.push(chunk)
        if (!final) return

        const content = new Uint8Array(fileBytes)
        let offset = 0
        for (const part of chunks) {
          content.set(part, offset)
          offset += part.byteLength
        }
        unzipped[file.name] = strFromU8(content)
      }
      file.start()
    })
    unzipper.register(UnzipInflate)
    for (let offset = 0; offset < bytes.byteLength; offset += ZIP_INPUT_CHUNK_BYTES) {
      const end = Math.min(offset + ZIP_INPUT_CHUNK_BYTES, bytes.byteLength)
      unzipper.push(bytes.subarray(offset, end), end === bytes.byteLength)
    }
  } catch (error) {
    if (error instanceof ProjectImportError) throw error
    fail('invalidArchive')
  }
  return unzipped
}

function readManifest(files) {
  const source = files[PROJECT_MANIFEST_FILE]
  if (source === undefined) return null

  try {
    const manifest = JSON.parse(source)
    if (
      manifest?.schemaVersion !== PROJECT_MANIFEST_VERSION ||
      !supportedModes.has(manifest.mode)
    ) {
      fail('invalidManifest')
    }
    return manifest
  } catch (error) {
    if (error instanceof ProjectImportError) throw error
    fail('invalidManifest')
  }
}

function detectMode(files) {
  if (typeof files[REACT_ENTRY_PATH] === 'string') return WORKSPACE_MODE_REACT
  if (
    typeof files['index.html'] === 'string' &&
    typeof files['script.js'] === 'string' &&
    typeof files['styles.css'] === 'string'
  ) {
    return WORKSPACE_MODE_WEB
  }
  if (
    typeof files['index.html'] === 'string' &&
    typeof files['script.js'] === 'string'
  ) {
    return WORKSPACE_MODE_JAVASCRIPT
  }
  return null
}

function stripCommonRoot(files) {
  const paths = Object.keys(files)
  if (paths.length === 0 || paths.some((path) => !path.includes('/'))) return null
  const root = paths[0].split('/')[0]
  if (paths.some((path) => path.split('/')[0] !== root)) return null

  return Object.fromEntries(paths.map((path) => [
    path.slice(root.length + 1),
    files[path],
  ]))
}

function resolveProjectRoot(files) {
  let manifest = readManifest(files)
  let mode = manifest?.mode ?? detectMode(files)
  if (mode) return { files, manifest, mode }

  const nestedFiles = stripCommonRoot(files)
  if (nestedFiles) {
    manifest = readManifest(nestedFiles)
    mode = manifest?.mode ?? detectMode(nestedFiles)
    if (mode) return { files: nestedFiles, manifest, mode }
  }

  fail('unsupportedProject')
}

function extractWebBody(indexHtml) {
  const document = new DOMParser().parseFromString(indexHtml, 'text/html')
  for (const script of document.body.querySelectorAll('script[src]')) {
    const source = script.getAttribute('src')?.replace(/^\.\//, '')
    if (source === 'script.js') script.remove()
  }
  return document.body.innerHTML.trim()
}

function importWeb(files, currentProject) {
  if (
    typeof files['index.html'] !== 'string' ||
    typeof files['styles.css'] !== 'string' ||
    typeof files['script.js'] !== 'string'
  ) {
    fail('incompleteProject')
  }

  return {
    project: {
      ...currentProject,
      html: extractWebBody(files['index.html']),
      css: files['styles.css'],
      javascript: files['script.js'],
      workspaceMode: WORKSPACE_MODE_WEB,
      activeEditor: 'html',
    },
    fileCount: 3,
  }
}

function importJavaScript(files, currentProject) {
  if (typeof files['script.js'] !== 'string') fail('incompleteProject')
  return {
    project: {
      ...currentProject,
      javascript: files['script.js'],
      workspaceMode: WORKSPACE_MODE_JAVASCRIPT,
      activeEditor: 'javascript',
    },
    fileCount: 1,
  }
}

function createReactFileMap(files) {
  if (typeof files[REACT_ENTRY_PATH] !== 'string') fail('missingReactEntry')

  const sourceEntries = Object.entries(files)
    .filter(([path]) => path.startsWith('src/'))
  const unsupportedPath = sourceEntries.find(([path]) => !supportedReactFile.test(path))
  if (unsupportedPath) fail('unsupportedReactFile')

  for (const [path] of sourceEntries) {
    const segments = path.split('/')
    for (let index = 0; index < segments.length - 1; index += 1) {
      const parent = segments.slice(0, index + 1).join('/')
      if (typeof files[parent] === 'string') fail('pathConflict')
    }
  }

  const fileMap = { src: { type: 'folder' } }
  for (const [path, content] of sourceEntries.sort(([left], [right]) =>
    left.localeCompare(right))) {
    const segments = path.split('/')
    for (let index = 1; index < segments.length - 1; index += 1) {
      const folder = segments.slice(0, index + 1).join('/')
      fileMap[folder] = { type: 'folder' }
    }
    fileMap[path] = { type: 'file', content }
  }
  return { fileMap, fileCount: sourceEntries.length }
}

function importReact(files, currentProject) {
  const { fileMap, fileCount } = createReactFileMap(files)
  const layout = currentProject.reactProject ?? createDefaultReactProject()
  const activeFile = fileMap['src/App.jsx']?.type === 'file'
    ? 'src/App.jsx'
    : REACT_ENTRY_PATH
  const expandedFolders = Object.entries(fileMap)
    .filter(([, node]) => node.type === 'folder')
    .map(([path]) => path)

  return {
    project: {
      ...currentProject,
      workspaceMode: WORKSPACE_MODE_REACT,
      reactProject: {
        files: fileMap,
        activeFile,
        openFiles: [activeFile],
        expandedFolders,
        explorerWidth: layout.explorerWidth,
        splitRatio: layout.splitRatio,
        previewWidth: layout.previewWidth,
      },
    },
    fileCount,
  }
}

export function importProjectArchive(archiveData, currentProject) {
  const archiveFiles = readArchive(archiveData)
  const { files, manifest, mode } = resolveProjectRoot(archiveFiles)
  let imported

  if (mode === WORKSPACE_MODE_WEB) imported = importWeb(files, currentProject)
  else if (mode === WORKSPACE_MODE_JAVASCRIPT) {
    imported = importJavaScript(files, currentProject)
  } else imported = importReact(files, currentProject)

  return {
    project: imported.project,
    summary: {
      mode,
      fileCount: imported.fileCount,
      detectedBy: manifest ? 'manifest' : 'structure',
    },
  }
}
