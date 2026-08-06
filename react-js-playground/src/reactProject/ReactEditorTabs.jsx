import { useRef } from 'react'
import { t } from '../i18n/i18n.js'
import { SUPPORTED_SOURCE_EXTENSIONS } from './virtualFileSystem.js'

const fileName = (path) => path.slice(path.lastIndexOf('/') + 1)

const extension = (path) => path.slice(path.lastIndexOf('.'))

export function ReactEditorTabs({
  language,
  project,
  onOpenFile,
  onCloseFile,
}) {
  const tabRefs = useRef([])
  const openFiles = project.openFiles.filter(
    (path) =>
      project.files[path]?.type === 'file' &&
      SUPPORTED_SOURCE_EXTENSIONS.has(extension(path)),
  )

  function activateTab(index) {
    const path = openFiles[index]
    if (!path) return
    onOpenFile(path)
    tabRefs.current[index]?.focus()
  }

  function handleTabKeyDown(event, index) {
    let nextIndex = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % openFiles.length
    else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + openFiles.length) % openFiles.length
    } else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = openFiles.length - 1
    else return

    event.preventDefault()
    activateTab(nextIndex)
  }

  if (openFiles.length === 0) {
    return (
      <div className="react-editor-tabs__empty" role="status">
        {t(language, 'files.emptyEditor')}
      </div>
    )
  }

  const activeTabPath = openFiles.includes(project.activeFile)
    ? project.activeFile
    : openFiles[0]

  return (
    <div
      className="react-editor-tabs"
      role="tablist"
      aria-label={t(language, 'files.openFiles')}
    >
      {openFiles.map((path, index) => {
        const name = fileName(path)
        const active = activeTabPath === path

        return (
          <div className="react-editor-tabs__item" role="presentation" key={path}>
            <button
              ref={(element) => {
                tabRefs.current[index] = element
              }}
              className="react-editor-tabs__tab"
              type="button"
              role="tab"
              aria-label={path}
              aria-selected={active}
              tabIndex={activeTabPath === path ? 0 : -1}
              title={path}
              onClick={() => onOpenFile(path)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {name}
            </button>
            <button
              className="react-editor-tabs__close"
              type="button"
              aria-label={t(language, 'files.closeFile', { name })}
              onClick={() => onCloseFile(path)}
            >
              <span className="react-editor-tabs__close-icon" aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
