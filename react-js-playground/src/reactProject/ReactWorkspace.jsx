import { useEffect, useRef, useState } from 'react'
import { CodeEditor } from '../editor/CodeEditor.jsx'
import { t } from '../i18n/i18n.js'
import { HorizontalResizeHandle } from '../layout/HorizontalResizeHandle.jsx'
import { OUTPUT_MIN_WIDTHS } from '../layout/panelWidths.js'
import { ResizablePanelGroup } from '../layout/ResizablePanelGroup.jsx'
import { OutputPanel } from '../output/OutputPanel.jsx'
import { ReactPreviewPane } from '../reactRunner/ReactPreviewPane.jsx'
import {
  DEFAULT_REACT_EXPLORER_WIDTH,
  DEFAULT_REACT_PREVIEW_WIDTH,
  DEFAULT_REACT_SPLIT_RATIO,
} from './reactProjectModel.js'
import { ReactEditorTabs } from './ReactEditorTabs.jsx'
import { ReactFileExplorer } from './ReactFileExplorer.jsx'
import {
  closeFile,
  createNode,
  deleteNode,
  openFile,
  renameNode,
  toggleFolder,
  updateFileContent,
} from './virtualFileSystem.js'

const EXPLORER_MIN_WIDTHS = [180, 360]

function updateFromOperation(project, operation, onProjectChange) {
  const result = operation(project)
  if (result.ok) onProjectChange(result.project)
  return result
}

export function ReactWorkspace({
  language,
  project,
  diagnostics,
  reveal,
  logs,
  run,
  successfulRun,
  previewError,
  onProjectChange,
  onRun,
  onFormatFile,
  onEditorBlur,
  onDiagnosticsChange,
  onOpenDiagnostic,
  onPreviewEvent,
  resolvedTheme,
}) {
  const [isFilesOpen, setIsFilesOpen] = useState(false)
  const drawerRef = useRef(null)
  const filesToggleRef = useRef(null)
  const focusEditorAfterCloseRef = useRef(false)
  const activeFile = project.activeFile
  const content = activeFile ? project.files[activeFile]?.content : null
  const editorLanguage = activeFile?.endsWith('.css') ? 'css' : 'jsx'
  const fileDiagnostics = diagnostics.filter(({ source }) => source === activeFile)

  useEffect(() => {
    if (isFilesOpen) drawerRef.current?.focus()
  }, [isFilesOpen])

  useEffect(() => {
    if (!focusEditorAfterCloseRef.current || !activeFile) return
    const editor = document.querySelector(
      `[aria-label="${activeFile} code editor"]`,
    )
    if (!editor) return
    focusEditorAfterCloseRef.current = false
    editor.focus()
  }, [activeFile])

  function closeFiles({ focusToggle = false, focusEditor = false } = {}) {
    focusEditorAfterCloseRef.current = focusEditor
    setIsFilesOpen(false)
    if (focusToggle) filesToggleRef.current?.focus()
  }

  function handleOpenFile(path) {
    const result = updateFromOperation(
      project,
      (current) => openFile(current, path),
      onProjectChange,
    )
    if (result.ok) closeFiles({ focusEditor: true })
    return result
  }

  return (
    <main
      className="react-workspace"
      style={{ '--react-split-ratio': `${project.splitRatio}%` }}
    >
      <div className="react-workspace__top">
        <button
          ref={filesToggleRef}
          className="react-files-toggle"
          type="button"
          aria-expanded={isFilesOpen}
          aria-controls="react-files-drawer"
          onClick={() => setIsFilesOpen((open) => !open)}
        >
          {t(language, 'files.title')}
        </button>
        <ResizablePanelGroup
          className="react-workspace__editor-group"
          widths={[project.explorerWidth, 100 - project.explorerWidth]}
          minimumWidths={EXPLORER_MIN_WIDTHS}
          defaultWidths={[DEFAULT_REACT_EXPLORER_WIDTH, 100 - DEFAULT_REACT_EXPLORER_WIDTH]}
          labels={[t(language, 'layout.resizeReactExplorerEditor')]}
          onChange={([explorerWidth]) => onProjectChange({ ...project, explorerWidth })}
        >
          <div
            ref={drawerRef}
            id="react-files-drawer"
            className={`react-files-drawer${isFilesOpen ? ' react-files-drawer--open' : ''}`}
            role="dialog"
            aria-label={t(language, 'files.title')}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape') closeFiles({ focusToggle: true })
            }}
          >
            <ReactFileExplorer
              language={language}
              project={project}
              selectedPath={activeFile}
              onSelectPath={() => {}}
              onOpenFile={handleOpenFile}
              onToggleFolder={(path) => updateFromOperation(project, (current) => toggleFolder(current, path), onProjectChange)}
              onCreateNode={(parent, name, type) => updateFromOperation(project, (current) => createNode(current, parent, name, type), onProjectChange)}
              onRenameNode={(path, name) => updateFromOperation(project, (current) => renameNode(current, path, name), onProjectChange)}
              onDeleteNode={(path) => updateFromOperation(project, (current) => deleteNode(current, path), onProjectChange)}
            />
          </div>
          <section className="react-workspace__editor">
            <ReactEditorTabs
              language={language}
              project={project}
              onOpenFile={(path) => updateFromOperation(project, (current) => openFile(current, path), onProjectChange)}
              onCloseFile={(path) => updateFromOperation(project, (current) => closeFile(current, path), onProjectChange)}
            />
            {activeFile && typeof content === 'string' ? (
              <CodeEditor
                key={activeFile}
                language={editorLanguage}
                sourceId={activeFile}
                ariaLabel={`${activeFile} code editor`}
                interfaceLanguage={language}
                value={content}
                diagnostics={fileDiagnostics}
                reveal={reveal}
                onChange={(nextContent) => {
                  const result = updateFileContent(project, activeFile, nextContent)
                  if (result.ok) onProjectChange(result.project)
                }}
                onDiagnosticsChange={onDiagnosticsChange}
                onFormat={onFormatFile}
                onRun={onRun}
                onBlur={onEditorBlur}
                resolvedTheme={resolvedTheme}
              />
            ) : null}
          </section>
        </ResizablePanelGroup>
      </div>
      <HorizontalResizeHandle
        label={t(language, 'layout.resizeReactRows')}
        value={project.splitRatio}
        minimum={30}
        maximum={75}
        onChange={(splitRatio) => onProjectChange({ ...project, splitRatio })}
        onReset={() => onProjectChange({ ...project, splitRatio: DEFAULT_REACT_SPLIT_RATIO })}
      />
      <div className="react-workspace__bottom">
        <ResizablePanelGroup
          className="react-workspace__output-group"
          widths={[project.previewWidth, 100 - project.previewWidth]}
          minimumWidths={OUTPUT_MIN_WIDTHS}
          defaultWidths={[DEFAULT_REACT_PREVIEW_WIDTH, 100 - DEFAULT_REACT_PREVIEW_WIDTH]}
          labels={[t(language, 'layout.resizePreviewOutput')]}
          onChange={([previewWidth]) => onProjectChange({ ...project, previewWidth })}
        >
          <ReactPreviewPane
            run={run}
            successfulRun={successfulRun}
            error={previewError}
            onEvent={onPreviewEvent}
            onOpenError={onOpenDiagnostic}
            labels={{
              title: t(language, 'preview.title'),
              frame: t(language, 'preview.reactFrame'),
              reload: t(language, 'preview.reload'),
              openSeparate: t(language, 'preview.openSeparate'),
              close: t(language, 'preview.close'),
              pendingFrame: t(language, 'preview.pendingReactFrame'),
              errorTitle: t(language, 'preview.reactErrorTitle'),
              openError: t(language, 'preview.openError'),
              suggestionTitle: t(language, 'preview.suggestionTitle'),
            }}
          />
          <OutputPanel
            language={language}
            groupLabel={t(language, 'output.group')}
            logs={logs}
            diagnostics={diagnostics}
            result={null}
            visibleTabs={['console', 'errors']}
            errorActivationKey={previewError?.id ?? null}
            onOpenDiagnostic={onOpenDiagnostic}
          />
        </ResizablePanelGroup>
      </div>
    </main>
  )
}
