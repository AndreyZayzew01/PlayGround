import { useEffect, useRef } from 'react'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import prettier from 'prettier/standalone'
import babelPlugin from 'prettier/plugins/babel'
import estreePlugin from 'prettier/plugins/estree'
import htmlPlugin from 'prettier/plugins/html'
import postcssPlugin from 'prettier/plugins/postcss'
import {
  collectSyntaxDiagnostics,
  diagnosticsChangedEffect,
  editorExtensions,
  isValidDiagnosticRange,
} from './editorExtensions.js'

const formats = {
  html: { parser: 'html', plugins: [htmlPlugin] },
  css: { parser: 'css', plugins: [postcssPlugin] },
  javascript: { parser: 'babel', plugins: [babelPlugin, estreePlugin] },
}

const noop = () => {}

// eslint-disable-next-line react-refresh/only-export-components
export async function formatSource(language, source) {
  if (!source.trim()) return source
  return prettier.format(source, {
    ...formats[language],
    semi: false,
    singleQuote: true,
  })
}

export function CodeEditor({
  language,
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
  const initialSettingsRef = useRef({ language, value })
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
    const { language: initialLanguage, value: initialValue } = initialSettingsRef.current
    const state = EditorState.create({
      doc: initialValue,
      extensions: editorExtensions(initialLanguage, callbacksRef, externalUpdateRef),
    })
    const view = new EditorView({ state, parent: containerRef.current })
    viewRef.current = view
    callbacksRef.current.onDiagnosticsChange(
      initialLanguage,
      collectSyntaxDiagnostics(state, initialLanguage),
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
    if (!view || reveal?.source !== language || !isValidDiagnosticRange(reveal, view.state.doc.length)) {
      return
    }

    view.dispatch({
      selection: { anchor: reveal.from, head: reveal.to },
      effects: EditorView.scrollIntoView(reveal.from, { y: 'center' }),
    })
    view.focus()
  }, [language, reveal])

  return <div ref={containerRef} />
}
