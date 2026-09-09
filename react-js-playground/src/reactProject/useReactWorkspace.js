import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { dedupeDiagnostics } from '../diagnostics/diagnostics.js'
import { formatReactFile } from '../editor/formatSource.js'
import { createRunIdentity } from '../preview/messageProtocol.js'
import { createReactRunDescriptor } from '../reactRunner/reactMessageProtocol.js'
import { createDefaultReactProject } from './reactProjectModel.js'
import { compileReactProject } from './compileReactProject.js'
import { openFile } from './virtualFileSystem.js'
import { createReactRuntimeDiagnostic } from './reactRuntimeDiagnostic.js'

const isRange = (diagnostic) =>
  Number.isInteger(diagnostic.from) && Number.isInteger(diagnostic.to)

export function useReactWorkspace({ project, updateProject, language, autoRun, autoFormat }) {
  const [run, setRun] = useState(null)
  const [successfulRun, setSuccessfulRun] = useState(null)
  const [logs, setLogs] = useState([])
  const [staticDiagnostics, setStaticDiagnostics] = useState({})
  const [compileDiagnostics, setCompileDiagnostics] = useState([])
  const [runtimeDiagnostics, setRuntimeDiagnostics] = useState([])
  const [reveal, setReveal] = useState(null)
  const projectRef = useRef(project)
  const activeRunRef = useRef(null)
  const compilerGenerationRef = useRef(0)
  const pendingAutoRunRef = useRef(null)

  useEffect(() => {
    projectRef.current = project
  }, [project])

  const reactProject = project.reactProject
  const diagnostics = useMemo(() => dedupeDiagnostics([
    ...Object.values(staticDiagnostics).flat(),
    ...compileDiagnostics,
    ...runtimeDiagnostics,
  ], language), [compileDiagnostics, language, runtimeDiagnostics, staticDiagnostics])
  const previewError = useMemo(() => dedupeDiagnostics([
    ...compileDiagnostics,
    ...runtimeDiagnostics,
  ], language).find(({ severity }) => severity === 'error') ?? null, [
    compileDiagnostics,
    language,
    runtimeDiagnostics,
  ])

  const cancelPendingAutoRun = useCallback(() => {
    if (pendingAutoRunRef.current === null) return
    window.clearTimeout(pendingAutoRunRef.current)
    pendingAutoRunRef.current = null
  }, [])

  const handleProjectChange = useCallback((nextReactProject) => {
    updateProject((current) => ({ ...current, reactProject: nextReactProject }))
  }, [updateProject])

  const runProject = useCallback(async () => {
    cancelPendingAutoRun()
    const snapshot = projectRef.current.reactProject
    if (!snapshot) return
    const generation = ++compilerGenerationRef.current
    let compiled
    try {
      compiled = await compileReactProject(snapshot)
    } catch (error) {
      compiled = {
        ok: false,
        diagnostics: [{
          code: 'react.syntax',
          source: snapshot.activeFile,
          message: error instanceof Error ? error.message : String(error),
        }],
      }
    }
    if (generation !== compilerGenerationRef.current) return
    if (!compiled.ok) {
      setCompileDiagnostics(compiled.diagnostics ?? [])
      setRuntimeDiagnostics([])
      setReveal(null)
      return
    }

    const descriptor = createReactRunDescriptor(
      compiled,
      createRunIdentity(),
      generation,
    )
    activeRunRef.current = descriptor
    setRun(descriptor)
    setLogs([])
    setCompileDiagnostics([])
    setRuntimeDiagnostics([])
    setReveal(null)
  }, [cancelPendingAutoRun])

  useEffect(() => {
    cancelPendingAutoRun()
    if (!autoRun || !reactProject) return undefined
    pendingAutoRunRef.current = window.setTimeout(() => {
      pendingAutoRunRef.current = null
      void runProject()
    }, 600)
    return cancelPendingAutoRun
  }, [autoRun, cancelPendingAutoRun, reactProject, runProject])

  const handlePreviewEvent = useCallback((event) => {
    const activeRun = activeRunRef.current
    if (!activeRun || event.runId !== activeRun.runId || event.token !== activeRun.token ||
      event.generation !== activeRun.generation) return
    if (event.type === 'render-success') {
      setSuccessfulRun(activeRun)
      return
    }
    if (event.type === 'console') {
      setLogs((current) => [...current, event])
      return
    }
    if (event.type === 'runtime-error' || event.type === 'unhandled-rejection') {
      const diagnostic = createReactRuntimeDiagnostic(
        {
        ...event,
        code: event.code || 'react.runnerFailure',
        source: event.source || projectRef.current.reactProject?.activeFile || 'runtime',
        severity: event.severity || 'error',
        message: event.message || 'React runner failed',
        },
        projectRef.current.reactProject,
      )
      setRuntimeDiagnostics((current) => [...current, diagnostic])
    }
  }, [])

  const handleDiagnosticsChange = useCallback((source, items) => {
    setStaticDiagnostics((current) => ({ ...current, [source]: items }))
  }, [])

  const handleOpenDiagnostic = useCallback((diagnostic) => {
    const current = projectRef.current.reactProject
    if (!current?.files[diagnostic.source]) return
    const opened = openFile(current, diagnostic.source)
    if (opened.ok) handleProjectChange(opened.project)
    setReveal(isRange(diagnostic) ? {
      source: diagnostic.source,
      from: diagnostic.from,
      to: diagnostic.to,
    } : null)
  }, [handleProjectChange])

  const formatFile = useCallback(async (path, { silent = false } = {}) => {
    const snapshot = projectRef.current.reactProject
    const source = snapshot?.files[path]?.content
    if (typeof source !== 'string') return
    try {
      const formatted = await formatReactFile(path, source)
      updateProject((current) => {
        const latest = current.reactProject
        if (latest?.files[path]?.content !== source) return current
        return {
          ...current,
          reactProject: {
            ...latest,
            files: {
              ...latest.files,
              [path]: { ...latest.files[path], content: formatted },
            },
          },
        }
      })
    } catch {
      if (!silent) throw new Error(`Could not format ${path}`)
    }
  }, [updateProject])

  const formatAll = useCallback(async () => {
    const snapshot = projectRef.current.reactProject
    if (!snapshot) return
    const files = Object.entries(snapshot.files)
      .filter(([path, node]) => node.type === 'file' && /\.(?:js|jsx|css)$/.test(path))
    const settled = await Promise.allSettled(files.map(async ([path, node]) => ({
      path,
      source: node.content,
      content: await formatReactFile(path, node.content),
    })))
    updateProject((current) => {
      const latest = current.reactProject
      if (!latest) return current
      const nextFiles = { ...latest.files }
      let changed = false
      for (const result of settled) {
        if (result.status !== 'fulfilled') continue
        const { path, source, content } = result.value
        if (nextFiles[path]?.content !== source) continue
        nextFiles[path] = { ...nextFiles[path], content }
        changed = true
      }
      return changed ? { ...current, reactProject: { ...latest, files: nextFiles } } : current
    })
  }, [updateProject])

  const handleEditorBlur = useCallback((path) => {
    if (autoFormat) void formatFile(path, { silent: true })
  }, [autoFormat, formatFile])

  const clearExecution = useCallback(() => {
    compilerGenerationRef.current += 1
    cancelPendingAutoRun()
    activeRunRef.current = null
    setRun(null)
    setSuccessfulRun(null)
    setLogs([])
    setStaticDiagnostics({})
    setCompileDiagnostics([])
    setRuntimeDiagnostics([])
    setReveal(null)
  }, [cancelPendingAutoRun])

  const reset = useCallback(() => {
    clearExecution()
    handleProjectChange(createDefaultReactProject())
  }, [clearExecution, handleProjectChange])

  return {
    run,
    successfulRun,
    logs,
    diagnostics,
    previewError,
    reveal,
    runProject,
    handleProjectChange,
    handlePreviewEvent,
    handleOpenDiagnostic,
    formatFile,
    formatAll,
    handleEditorBlur,
    clearExecution,
    reset,
    onDiagnosticsChange: handleDiagnosticsChange,
  }
}
