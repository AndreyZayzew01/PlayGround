import { useEffect, useRef } from 'react'
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  collectSyntaxDiagnostics,
  diagnosticsChangedEffect,
  editorThemeExtension,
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
  resolvedTheme = 'dark',
}) {
  const containerRef = useRef(null)
  const viewRef = useRef(null)
  const externalUpdateRef = useRef(false)
  const themeCompartmentRef = useRef(new Compartment())
  const initialSettingsRef = useRef({
    language,
    sourceId,
    ariaLabel,
    value,
    resolvedTheme,
  })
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
      resolvedTheme: initialResolvedTheme,
    } = initialSettingsRef.current
    const state = EditorState.create({
      doc: initialValue,
      extensions: [
        ...editorExtensions(
          initialLanguage,
          callbacksRef,
          externalUpdateRef,
          initialSourceId,
          initialAriaLabel,
        ),
        themeCompartmentRef.current.of(
          editorThemeExtension(initialResolvedTheme),
        ),
      ],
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
    const view = viewRef.current
    if (!view) return

    view.dispatch({
      effects: themeCompartmentRef.current.reconfigure(
        editorThemeExtension(resolvedTheme),
      ),
    })
  }, [resolvedTheme])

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
