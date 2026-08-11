import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'
import { Toolbar } from './components/Toolbar.jsx'
import { dedupeDiagnostics } from './diagnostics/diagnostics.js'
import { formatSource } from './editor/formatSource.js'
import { EditorGrid } from './editor/EditorGrid.jsx'
import { downloadProjectArchive } from './export/projectArchive.js'
import {
  buildProjectExportFiles,
  getProjectArchiveName,
} from './export/projectExport.js'
import { t } from './i18n/i18n.js'
import {
  importProjectArchive,
  ProjectImportError,
} from './import/projectImport.js'
import { ResizablePanelGroup } from './layout/ResizablePanelGroup.jsx'
import {
  DEFAULT_PREVIEW_WIDTH,
  OUTPUT_MIN_WIDTHS,
} from './layout/panelWidths.js'
import { OutputPanel } from './output/OutputPanel.jsx'
import { ReactWorkspace } from './reactProject/ReactWorkspace.jsx'
import { useReactWorkspace } from './reactProject/useReactWorkspace.js'
import { ensureReactProject } from './reactProject/reactProjectModel.js'
import { PreviewPane } from './preview/PreviewPane.jsx'
import {
  instrumentJavaScript,
  mapGeneratedPosition,
} from './preview/codeInstrumenter.js'
import { sanitizeHtml } from './preview/htmlSanitizer.js'
import {
  createRunDescriptor,
  createRunIdentity,
} from './preview/messageProtocol.js'
import { createDefaultProject } from './project/defaultProject.js'
import {
  loadProject,
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  normalizeSplitRatio,
  saveProject,
} from './project/projectStorage.js'
import {
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_REACT,
} from './project/workspaceMode.js'
import { useTheme } from './theme/useTheme.js'

const editorLanguages = ['html', 'css', 'javascript']
const keyboardSplitStep = 2

function clampSplitRatio(value) {
  return normalizeSplitRatio(Math.round(value * 10) / 10)
}

function getWorkspaceContentBox(element) {
  const bounds = element.getBoundingClientRect()
  const styles = window.getComputedStyle(element)
  const paddingTop = Number.parseFloat(styles.paddingTop) || 0
  const paddingBottom = Number.parseFloat(styles.paddingBottom) || 0
  return {
    top: bounds.top + paddingTop,
    height: Math.max(0, bounds.height - paddingTop - paddingBottom),
  }
}

function addSourceRange(diagnostic, source) {
  if (
    Number.isInteger(diagnostic.from) ||
    !Number.isInteger(diagnostic.line) ||
    !Number.isInteger(diagnostic.column)
  ) {
    return diagnostic
  }

  const lines = source.split('\n')
  const lineIndex = diagnostic.line - 1
  if (lineIndex < 0 || lineIndex >= lines.length) return diagnostic

  const lineStart = lines
    .slice(0, lineIndex)
    .reduce((offset, line) => offset + line.length + 1, 0)
  const from = Math.min(
    lineStart + Math.max(0, diagnostic.column - 1),
    lineStart + lines[lineIndex].length,
  )
  return {
    ...diagnostic,
    from,
    to: Math.min(source.length, from + 1),
  }
}

function combinePreviewErrorName(name, message) {
  const normalizedName = typeof name === 'string' ? name.trim() : ''
  const normalizedMessage = String(message ?? '').trim()
  if (
    !normalizedName ||
    normalizedMessage === normalizedName ||
    normalizedMessage.startsWith(`${normalizedName}:`)
  ) {
    return normalizedMessage || normalizedName
  }
  return normalizedMessage
    ? `${normalizedName}: ${normalizedMessage}`
    : normalizedName
}

function App() {
  const { themeMode, resolvedTheme, setThemeMode } = useTheme()
  const [initialLoad] = useState(() =>
    loadProject(window.localStorage, navigator.language))
  const [project, setProject] = useState(initialLoad.project)
  const [run, setRun] = useState(null)
  const [logs, setLogs] = useState([])
  const [staticDiagnostics, setStaticDiagnostics] = useState({
    html: [],
    css: [],
    javascript: [],
  })
  const [preparationDiagnostics, setPreparationDiagnostics] = useState([])
  const [runtimeDiagnostics, setRuntimeDiagnostics] = useState([])
  const [result, setResult] = useState(null)
  const [saveStatus, setSaveStatus] = useState('saved')
  const [notice, setNotice] = useState(
    initialLoad.recovered ? 'notice.storageRecovered' : null)
  const [reveal, setReveal] = useState(null)
  const projectRef = useRef(initialLoad.project)
  const runRef = useRef(null)
  const runPositionMapRef = useRef(null)
  const autoRunTimerRef = useRef(null)
  const formatGenerationRef = useRef(0)
  const importGenerationRef = useRef(0)
  const workspaceRef = useRef(null)
  const resizePointerRef = useRef(null)

  const updateProject = useCallback((updater) => {
    setProject((current) => {
      const next = typeof updater === 'function' ? updater(current) : updater
      projectRef.current = next
      return next
    })
  }, [])

  const reactWorkspace = useReactWorkspace({
    project,
    updateProject,
    language: project.language,
    autoRun: project.autoRun,
    autoFormat: project.autoFormat,
  })
  const {
    clearExecution: clearReactExecution,
    runProject: runReactProject,
  } = reactWorkspace
  const reactMode = project.workspaceMode === WORKSPACE_MODE_REACT

  const cancelPendingAutoRun = useCallback(() => {
    if (autoRunTimerRef.current === null) return
    window.clearTimeout(autoRunTimerRef.current)
    autoRunTimerRef.current = null
  }, [])

  const runProject = useCallback(() => {
    cancelPendingAutoRun()
    const currentProject = projectRef.current
    const identity = createRunIdentity()
    const sanitized = sanitizeHtml(currentProject.html)
    const instrumented = instrumentJavaScript(
      currentProject.javascript,
      identity.guardIdentifier,
    )

    setPreparationDiagnostics([
      ...sanitized.warnings,
      ...instrumented.syntaxDiagnostics,
    ])

    if (instrumented.syntaxDiagnostics.length > 0) {
      return
    }

    setRuntimeDiagnostics([])
    setLogs([])
    setResult(null)
    setReveal(null)
    const descriptor = createRunDescriptor({
      html: sanitized.html,
      css: currentProject.css,
      javascript: instrumented.code,
    }, identity)
    runRef.current = descriptor
    runPositionMapRef.current = {
      runId: descriptor.runId,
      mappings: instrumented.positionMap,
    }
    setRun(descriptor)
  }, [cancelPendingAutoRun])

  useEffect(() => {
    const statusTimer = window.setTimeout(() => {
      setSaveStatus('saving')
    }, 0)
    const saveTimer = window.setTimeout(() => {
      saveProject(window.localStorage, project)
      setSaveStatus('saved')
    }, 300)
    return () => {
      window.clearTimeout(statusTimer)
      window.clearTimeout(saveTimer)
    }
  }, [project])

  useEffect(() => {
    cancelPendingAutoRun()
    if (!project.autoRun || project.workspaceMode === WORKSPACE_MODE_REACT) {
      return undefined
    }
    autoRunTimerRef.current = window.setTimeout(runProject, 600)
    return cancelPendingAutoRun
  }, [
    cancelPendingAutoRun,
    project.autoRun,
    project.css,
    project.html,
    project.javascript,
    project.workspaceMode,
    runProject,
  ])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (
        event.defaultPrevented ||
        event.key !== 'Enter' ||
        (!event.ctrlKey && !event.metaKey)
      ) {
        return
      }
      event.preventDefault()
      if (projectRef.current.workspaceMode === WORKSPACE_MODE_REACT) {
        void runReactProject()
      } else {
        runProject()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [runReactProject, runProject])

  const handlePreviewEvent = useCallback((event) => {
    const activeRun = runRef.current
    if (
      event.type === 'ready' ||
      !activeRun ||
      event.runId !== activeRun.runId ||
      event.token !== activeRun.token
    ) {
      return
    }

    if (event.type === 'console') {
      setLogs((current) => [...current, event])
      return
    }
    if (event.type === 'runtime-error' || event.type === 'unhandled-rejection') {
      const source = editorLanguages.includes(event.source)
        ? event.source
        : 'javascript'
      const positionMap = runPositionMapRef.current
      const location = (
        source === 'javascript' &&
        positionMap?.runId === activeRun.runId
      )
        ? mapGeneratedPosition(
            positionMap.mappings,
            event.line,
            event.column,
          )
        : { line: event.line, column: event.column }
      setRuntimeDiagnostics((current) => [
        ...current,
        addSourceRange({
          ...event,
          ...location,
          message: combinePreviewErrorName(event.name, event.message),
          source,
          severity: event.severity || 'error',
        }, projectRef.current[source]),
      ])
      if (event.code === 'runtime.timeout') {
        runRef.current = null
        runPositionMapRef.current = null
        setRun(null)
      }
      return
    }
    if (event.type === 'result') setResult(event.value)
  }, [])

  const handleCodeChange = useCallback((language, value) => {
    formatGenerationRef.current += 1
    updateProject((current) => ({ ...current, [language]: value }))
  }, [updateProject])

  const handleDiagnosticsChange = useCallback((source, items) => {
    setStaticDiagnostics((current) => ({ ...current, [source]: items }))
  }, [])

  const handleWorkspaceModeChange = useCallback((workspaceMode) => {
    updateProject((current) => {
      const next = workspaceMode === WORKSPACE_MODE_REACT
        ? ensureReactProject(current)
        : current
      return {
        ...next,
        workspaceMode,
        activeEditor: workspaceMode === WORKSPACE_MODE_JAVASCRIPT
          ? 'javascript'
          : next.activeEditor,
      }
    })
    setReveal(null)
  }, [updateProject])

  const formatLanguages = useCallback(async (
    languages,
    { silent = false } = {},
  ) => {
    const generation = ++formatGenerationRef.current
    const snapshot = projectRef.current
    try {
      const formatted = await Promise.all(
        languages.map(async (language) => [
          language,
          await formatSource(language, snapshot[language]),
        ]),
      )
      if (generation !== formatGenerationRef.current) return
      updateProject((current) => {
        if (languages.some((language) => current[language] !== snapshot[language])) {
          return current
        }
        return Object.fromEntries([
          ...Object.entries(current),
          ...formatted,
        ])
      })
      if (!silent) setNotice(null)
    } catch {
      if (generation !== formatGenerationRef.current) return
      if (!silent) setNotice('notice.formatFailed')
    }
  }, [updateProject])

  const handleFormat = useCallback((language) => {
    void formatLanguages([language])
  }, [formatLanguages])

  const handleEditorBlur = useCallback((language) => {
    if (!projectRef.current.autoFormat) return
    void formatLanguages([language], { silent: true })
  }, [formatLanguages])

  const handleReset = useCallback(() => {
    const { language, workspaceMode } = projectRef.current
    if (!window.confirm(t(language, 'confirm.reset'))) return
    if (workspaceMode === WORKSPACE_MODE_REACT) {
      reactWorkspace.reset()
      return
    }
    formatGenerationRef.current += 1
    const resetProject = createDefaultProject(language)
    updateProject({
      ...resetProject,
      workspaceMode,
      activeEditor: workspaceMode === WORKSPACE_MODE_JAVASCRIPT
        ? 'javascript'
        : resetProject.activeEditor,
    })
    setNotice(null)
    setReveal(null)
  }, [reactWorkspace, updateProject])

  const handleExport = useCallback(() => {
    try {
      const current = projectRef.current
      const files = buildProjectExportFiles(current, current.workspaceMode)
      downloadProjectArchive(
        files,
        getProjectArchiveName(current.workspaceMode),
      )
      setNotice(null)
    } catch {
      setNotice('notice.exportFailed')
    }
  }, [])

  const handleImportFile = useCallback(async (file) => {
    const generation = ++importGenerationRef.current
    try {
      const archive = await file.arrayBuffer()
      if (generation !== importGenerationRef.current) return
      const current = projectRef.current
      const imported = importProjectArchive(archive, current)
      const mode = t(current.language, `mode.${imported.summary.mode}`)
      const confirmed = window.confirm(t(current.language, 'confirm.importProject', {
        mode,
        count: imported.summary.fileCount,
      }))
      if (!confirmed) return

      formatGenerationRef.current += 1
      cancelPendingAutoRun()
      clearReactExecution()
      runRef.current = null
      runPositionMapRef.current = null
      setRun(null)
      setLogs([])
      setStaticDiagnostics({ html: [], css: [], javascript: [] })
      setPreparationDiagnostics([])
      setRuntimeDiagnostics([])
      setResult(null)
      setReveal(null)
      updateProject(imported.project)
      setNotice('notice.imported')
    } catch (error) {
      if (generation !== importGenerationRef.current) return
      const code = error instanceof ProjectImportError ? error.code : 'failed'
      setNotice(`notice.import.${code}`)
    }
  }, [cancelPendingAutoRun, clearReactExecution, updateProject])

  const handleOpenDiagnostic = useCallback((diagnostic) => {
    if (!editorLanguages.includes(diagnostic.source)) return
    updateProject((current) => ({
      ...current,
      activeEditor: diagnostic.source,
    }))
    setReveal(
      Number.isInteger(diagnostic.from) && Number.isInteger(diagnostic.to)
        ? {
            source: diagnostic.source,
            from: diagnostic.from,
            to: diagnostic.to,
          }
        : null,
    )
  }, [updateProject])

  const updateSplitRatio = useCallback((nextRatio) => {
    updateProject((current) => {
      const splitRatio = clampSplitRatio(
        typeof nextRatio === 'function'
          ? nextRatio(current.splitRatio)
          : nextRatio,
      )
      return splitRatio === current.splitRatio
        ? current
        : { ...current, splitRatio }
    })
  }, [updateProject])

  const handleResizePointerDown = useCallback((event) => {
    if (event.button !== 0) return
    const separatorBounds = event.currentTarget.getBoundingClientRect()
    resizePointerRef.current = {
      pointerId: event.pointerId,
      grabOffset: event.clientY - separatorBounds.top,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
  }, [])

  const handleResizePointerMove = useCallback((event) => {
    const drag = resizePointerRef.current
    const workspace = workspaceRef.current
    if (drag?.pointerId !== event.pointerId || !workspace) return
    const contentBox = getWorkspaceContentBox(workspace)
    if (contentBox.height <= 0) return
    const separatorTop = event.clientY - drag.grabOffset
    updateSplitRatio(
      ((separatorTop - contentBox.top) / contentBox.height) * 100,
    )
  }, [updateSplitRatio])

  const handleResizePointerEnd = useCallback((event) => {
    if (resizePointerRef.current?.pointerId !== event.pointerId) return
    resizePointerRef.current = null
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId)
      } catch {
        // Capture may be released by the browser between the check and release.
      }
    }
  }, [])

  const handleLostPointerCapture = useCallback((event) => {
    if (resizePointerRef.current?.pointerId === event.pointerId) {
      resizePointerRef.current = null
    }
  }, [])

  const handleResizeKeyDown = useCallback((event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const direction = event.key === 'ArrowUp' ? -1 : 1
    updateSplitRatio((current) => current + direction * keyboardSplitStep)
  }, [updateSplitRatio])

  const allDiagnostics = dedupeDiagnostics([
    ...staticDiagnostics.html,
    ...staticDiagnostics.css,
    ...staticDiagnostics.javascript,
    ...preparationDiagnostics,
    ...runtimeDiagnostics,
  ], project.language)
  const javascriptOnly = project.workspaceMode === WORKSPACE_MODE_JAVASCRIPT
  const visibleDiagnostics = javascriptOnly
    ? allDiagnostics.filter(({ source }) => source === 'javascript')
    : allDiagnostics

  return (
    <div className="app-root">
      <header className="app-header">
        <h1 className="app-title">{t(project.language, 'app.title')}</h1>
        <Toolbar
          language={project.language}
          workspaceMode={project.workspaceMode}
          autoRun={project.autoRun}
          autoFormat={project.autoFormat}
          themeMode={themeMode}
          saveStatus={saveStatus}
          onRun={reactMode ? reactWorkspace.runProject : runProject}
          onFormatAll={() => {
            if (reactMode) {
              void reactWorkspace.formatAll()
              return
            }
            void formatLanguages(
              javascriptOnly ? ['javascript'] : editorLanguages,
            )
          }}
          onReset={handleReset}
          onExport={handleExport}
          onImportFile={handleImportFile}
          onWorkspaceModeChange={handleWorkspaceModeChange}
          onLanguageChange={(language) => {
            updateProject((current) => ({ ...current, language }))
          }}
          onAutoRunChange={(autoRun) => {
            updateProject((current) => ({ ...current, autoRun }))
          }}
          onAutoFormatChange={(autoFormat) => {
            updateProject((current) => ({ ...current, autoFormat }))
          }}
          onThemeModeChange={setThemeMode}
        />
        {notice && <p role="status">{t(project.language, notice)}</p>}
      </header>

      <main
        ref={workspaceRef}
        className={`app-main${reactMode ? ' app-main--react' : ''}`}
        style={{ '--editor-ratio': `${project.splitRatio}%` }}
      >
        {reactMode ? (
          <ReactWorkspace
            language={project.language}
            project={project.reactProject}
            diagnostics={reactWorkspace.diagnostics}
            reveal={reactWorkspace.reveal}
            logs={reactWorkspace.logs}
            run={reactWorkspace.run}
            successfulRun={reactWorkspace.successfulRun}
            previewError={reactWorkspace.previewError}
            onProjectChange={reactWorkspace.handleProjectChange}
            onRun={reactWorkspace.runProject}
            onFormatFile={reactWorkspace.formatFile}
            onEditorBlur={reactWorkspace.handleEditorBlur}
            onDiagnosticsChange={reactWorkspace.onDiagnosticsChange}
            onOpenDiagnostic={reactWorkspace.handleOpenDiagnostic}
            onPreviewEvent={reactWorkspace.handlePreviewEvent}
            resolvedTheme={resolvedTheme}
          />
        ) : (
          <>
        <EditorGrid
          project={project}
          workspaceMode={project.workspaceMode}
          diagnostics={allDiagnostics}
          reveal={reveal}
          activeEditor={project.activeEditor}
          onActiveEditorChange={(activeEditor) => {
            updateProject((current) => ({ ...current, activeEditor }))
          }}
          onCodeChange={handleCodeChange}
          onDiagnosticsChange={handleDiagnosticsChange}
          onFormat={handleFormat}
          onRun={runProject}
          onEditorBlur={handleEditorBlur}
          editorWidths={project.editorWidths}
          onEditorWidthsChange={(editorWidths) => {
            updateProject((current) => ({ ...current, editorWidths }))
          }}
          labels={{
            html: t(project.language, 'editor.html'),
            css: t(project.language, 'editor.css'),
            javascript: t(project.language, 'editor.javascript'),
            format: t(project.language, 'editor.format'),
            group: t(project.language, 'editor.group'),
            resizeEditors: [
              t(project.language, 'layout.resizeHtmlJavaScript'),
              t(project.language, 'layout.resizeJavaScriptCss'),
            ],
            errors: {
              html: t(project.language, 'editor.errors', {
                language: t(project.language, 'editor.html'),
              }),
              css: t(project.language, 'editor.errors', {
                language: t(project.language, 'editor.css'),
              }),
              javascript: t(project.language, 'editor.errors', {
                language: t(project.language, 'editor.javascript'),
              }),
            },
          }}
          resolvedTheme={resolvedTheme}
        />
        <div
          className="workspace-separator"
          role="separator"
          aria-label={
            project.language === 'ru'
              ? 'Изменить размер редакторов'
              : 'Resize editors'
          }
          aria-orientation="horizontal"
          aria-valuemin={MIN_SPLIT_RATIO}
          aria-valuemax={MAX_SPLIT_RATIO}
          aria-valuenow={project.splitRatio}
          tabIndex={0}
          onKeyDown={handleResizeKeyDown}
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerEnd}
          onPointerCancel={handleResizePointerEnd}
          onLostPointerCapture={handleLostPointerCapture}
        >
          <span aria-hidden="true" />
        </div>
        <ResizablePanelGroup
          className={`app-output${
            javascriptOnly ? ' app-output--javascript' : ''
          }`}
          widths={[project.previewWidth, 100 - project.previewWidth]}
          minimumWidths={OUTPUT_MIN_WIDTHS}
          defaultWidths={[
            DEFAULT_PREVIEW_WIDTH,
            100 - DEFAULT_PREVIEW_WIDTH,
          ]}
          labels={[t(project.language, 'layout.resizePreviewOutput')]}
          onChange={([previewWidth]) => {
            updateProject((current) => ({ ...current, previewWidth }))
          }}
        >
          <PreviewPane
            run={run}
            onEvent={handlePreviewEvent}
            hidden={javascriptOnly}
            labels={{
              title: t(project.language, 'preview.title'),
              reload: t(project.language, 'preview.reload'),
              openSeparate: t(project.language, 'preview.openSeparate'),
              close: t(project.language, 'preview.close'),
            }}
          />
          <OutputPanel
            language={project.language}
            groupLabel={t(project.language, 'output.group')}
            logs={logs}
            diagnostics={visibleDiagnostics}
            result={result}
            onOpenDiagnostic={handleOpenDiagnostic}
          />
        </ResizablePanelGroup>
          </>
        )}
      </main>
    </div>
  )
}

export default App
