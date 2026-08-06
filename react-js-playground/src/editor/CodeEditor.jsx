import { useEffect, useRef } from 'react'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  collectSyntaxDiagnostics,
  diagnosticsChangedEffect,
  editorExtensions,
  isValidDiagnosticRange,
} from './editorExtensions.js'

const noop = () => {}

export function CodeEditor({
  language,
  sourceId = language,
  ariaLabel = `${language.toUpperCase()} code editor`,
  interfaceLanguage,
  value,
  onChange,
  diagnostics = [],
  reveal,
  onDiagnosticsChange,
  onFormat,
  onRun,
  onBlur = noop,
}) {
  const containerRef = useRef(null)
  const viewRef = useRef(null)
  const externalUpdateRef = useRef(false)
  const initialSettingsRef = useRef({ language, sourceId, ariaLabel, value })
  const callbacksRef = useRef({
    onChange,
    onDiagnosticsChange,
    onFormat,
    onRun,
    onBlur,
    diagnostics,
    interfaceLanguage,
  })

  useEffect(() => {
    callbacksRef.current = {
      onChange,
      onDiagnosticsChange,
      onFormat,
      onRun,
      onBlur,
      diagnostics,
      interfaceLanguage,
    }
  }, [
    diagnostics,
    interfaceLanguage,
    onChange,
    onDiagnosticsChange,
    onFormat,
    onRun,
    onBlur,
  ])

  useEffect(() => {
    const {
      language: initialLanguage,
      sourceId: initialSourceId,
      ariaLabel: initialAriaLabel,
      value: initialValue,
    } = initialSettingsRef.current
    const state = EditorState.create({
      doc: initialValue,
      extensions: editorExtensions(
        initialLanguage,
        callbacksRef,
        externalUpdateRef,
        initialSourceId,
        initialAriaLabel,
      ),
    })
    const view = new EditorView({ state, parent: containerRef.current })
    viewRef.current = view
    callbacksRef.current.onDiagnosticsChange(
      initialSourceId,
      collectSyntaxDiagnostics(state, initialSourceId),
    )

    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [])

  useEffect(() => {
    const view = viewRef.current
    if (!view || value === view.state.doc.toString()) return

    externalUpdateRef.current = true
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
    externalUpdateRef.current = false
  }, [value])

  useEffect(() => {
    if (viewRef.current) viewRef.current.dispatch({ effects: diagnosticsChangedEffect.of(null) })
  }, [diagnostics, interfaceLanguage])

  useEffect(() => {
    const view = viewRef.current
    if (!view || reveal?.source !== sourceId || !isValidDiagnosticRange(reveal, view.state.doc.length)) {
      return
    }

    view.dispatch({
      selection: { anchor: reveal.from, head: reveal.to },
      effects: EditorView.scrollIntoView(reveal.from, { y: 'center' }),
    })
    view.focus()
  }, [reveal, sourceId])

  return <div ref={containerRef} />
}
