import { useRef, useState } from 'react'
import { t } from '../i18n/i18n.js'
import { buildFileTree } from './virtualFileSystem.js'

const nodeName = (path) => path.slice(path.lastIndexOf('/') + 1)

const parentPath = (path) => {
  const separatorIndex = path.lastIndexOf('/')
  return separatorIndex === -1 ? null : path.slice(0, separatorIndex)
}

const sortNodes = (nodes) =>
  [...nodes].sort((left, right) => {
    if (left.type !== right.type) return left.type === 'folder' ? -1 : 1
    return left.name.localeCompare(right.name)
  })

function flattenVisibleNodes(nodes, expandedFolders, level = 1, parent = null) {
  const visible = []

  for (const node of sortNodes(nodes)) {
    const entry = { ...node, level, parent }
    visible.push(entry)
    if (node.type === 'folder' && expandedFolders.includes(node.path)) {
      visible.push(
        ...flattenVisibleNodes(node.children, expandedFolders, level + 1, node.path),
      )
    }
  }

  return visible
}

function operationError(language, code) {
  return t(language, `files.error.${code ?? 'unknown'}`)
}

export function ReactFileExplorer({
  language,
  project,
  selectedPath,
  onSelectPath,
  onOpenFile,
  onToggleFolder,
  onCreateNode,
  onRenameNode,
  onDeleteNode,
}) {
  const visibleNodes = flattenVisibleNodes(
    buildFileTree(project.files),
    project.expandedFolders,
  )
  const visiblePaths = new Set(visibleNodes.map((node) => node.path))
  const initialPath = visiblePaths.has(selectedPath)
    ? selectedPath
    : visibleNodes[0]?.path ?? null
  const [focusedPath, setFocusedPath] = useState(initialPath)
  const [action, setAction] = useState(null)
  const [actionError, setActionError] = useState(null)
  const nodeRefs = useRef(new Map())
  const rovingPath = visiblePaths.has(focusedPath) ? focusedPath : initialPath
  const selectedNode = project.files[selectedPath]
  const selectedParent = selectedNode?.type === 'file'
    ? parentPath(selectedPath)
    : null
  const selectedFolder =
    selectedNode?.type === 'folder'
      ? selectedPath
      : project.files[selectedParent]?.type === 'folder'
        ? selectedParent
        : 'src'

  function moveFocus(path) {
    if (!path) return
    setFocusedPath(path)
    onSelectPath(path)
    nodeRefs.current.get(path)?.focus()
  }

  function activateNode(node) {
    setFocusedPath(node.path)
    onSelectPath(node.path)
    if (node.type === 'folder') onToggleFolder(node.path)
    else onOpenFile(node.path)
  }

  function handleTreeKeyDown(event, node, index) {
    let destination = null

    if (event.key === 'ArrowDown') {
      destination = visibleNodes[Math.min(index + 1, visibleNodes.length - 1)]?.path
    } else if (event.key === 'ArrowUp') {
      destination = visibleNodes[Math.max(index - 1, 0)]?.path
    } else if (event.key === 'Home') {
      destination = visibleNodes[0]?.path
    } else if (event.key === 'End') {
      destination = visibleNodes.at(-1)?.path
    } else if (event.key === 'ArrowRight' && node.type === 'folder') {
      if (!project.expandedFolders.includes(node.path)) {
        onToggleFolder(node.path)
      } else {
        destination = visibleNodes[index + 1]?.parent === node.path
          ? visibleNodes[index + 1].path
          : null
      }
    } else if (event.key === 'ArrowLeft') {
      if (
        node.type === 'folder' &&
        project.expandedFolders.includes(node.path)
      ) {
        onToggleFolder(node.path)
      } else {
        destination = node.parent
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      activateNode(node)
    } else {
      return
    }

    event.preventDefault()
    if (destination) moveFocus(destination)
  }

  function startCreate(type) {
    setAction({ kind: 'create', type, parent: selectedFolder, name: '' })
    setActionError(null)
  }

  function startRename() {
    setAction({ kind: 'rename', path: selectedPath, name: nodeName(selectedPath) })
    setActionError(null)
  }

  function submitAction(event) {
    event.preventDefault()
    if (!action) return

    const result = action.kind === 'create'
      ? onCreateNode(action.parent, action.name, action.type)
      : onRenameNode(action.path, action.name)

    if (result?.ok) {
      setAction(null)
      setActionError(null)
    } else {
      setActionError(operationError(language, result?.code))
    }
  }

  function deleteSelectedNode() {
    const name = nodeName(selectedPath)
    if (!window.confirm(t(language, 'files.confirmDelete', { name }))) return

    const result = onDeleteNode(selectedPath)
    setActionError(result?.ok ? null : operationError(language, result?.code))
  }

  const actionLabel = action?.kind === 'rename'
    ? t(language, 'files.rename')
    : t(language, action?.type === 'folder' ? 'files.addFolder' : 'files.addFile')

  return (
    <section className="react-file-explorer" aria-labelledby="react-files-title">
      <header className="react-file-explorer__header">
        <h2 id="react-files-title">{t(language, 'files.title')}</h2>
        {!action && (
          <div className="react-file-explorer__actions">
            <button type="button" onClick={() => startCreate('file')}>
              {t(language, 'files.addFile')}
            </button>
            <button type="button" onClick={() => startCreate('folder')}>
              {t(language, 'files.addFolder')}
            </button>
            {selectedPath && selectedPath !== 'src' && selectedNode && (
              <>
                <button type="button" onClick={startRename}>
                  {t(language, 'files.rename')}
                </button>
                <button type="button" onClick={deleteSelectedNode}>
                  {t(language, 'files.delete')}
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {action && (
        <form className="react-file-explorer__form" onSubmit={submitAction}>
          <input
            autoFocus
            aria-label={actionLabel}
            value={action.name}
            onChange={(event) => {
              setAction({ ...action, name: event.target.value })
              setActionError(null)
            }}
          />
          <button type="submit">{actionLabel}</button>
          <button type="button" onClick={() => setAction(null)}>
            {t(language, 'files.cancel')}
          </button>
        </form>
      )}

      {actionError && (
        <p className="react-file-explorer__error" role="alert">
          {actionError}
        </p>
      )}

      <div
        className="react-file-explorer__tree"
        role="tree"
        aria-labelledby="react-files-title"
      >
        {visibleNodes.length === 0 ? (
          <p className="react-file-explorer__empty">{t(language, 'files.empty')}</p>
        ) : (
          visibleNodes.map((node, index) => (
            <div
              key={node.path}
              ref={(element) => {
                if (element) nodeRefs.current.set(node.path, element)
                else nodeRefs.current.delete(node.path)
              }}
              className="react-file-explorer__item"
              role="treeitem"
              aria-expanded={
                node.type === 'folder'
                  ? project.expandedFolders.includes(node.path)
                  : undefined
              }
              aria-level={node.level}
              aria-selected={selectedPath === node.path}
              tabIndex={rovingPath === node.path ? 0 : -1}
              style={{ '--tree-indent': `${(node.level - 1) * 14}px` }}
              onClick={() => activateNode(node)}
              onFocus={() => setFocusedPath(node.path)}
              onKeyDown={(event) => handleTreeKeyDown(event, node, index)}
            >
              <span
                className={`react-file-explorer__icon react-file-explorer__icon--${node.type}`}
                aria-hidden="true"
              />
              <span className="react-file-explorer__name">{node.name}</span>
            </div>
          ))
        )}
      </div>
    </section>
  )
}
