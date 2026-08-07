import { useRef } from 'react'
import {
  DEFAULT_EDITOR_WIDTHS,
  EDITOR_MIN_WIDTHS,
} from '../layout/panelWidths.js'
import { ResizablePanelGroup } from '../layout/ResizablePanelGroup.jsx'
import { WORKSPACE_MODE_JAVASCRIPT } from '../project/workspaceMode.js'
import { CodeEditor } from './CodeEditor.jsx'

const editorLanguages = ['html', 'javascript', 'css']

function widthsForDisplay([html, css, javascript]) {
  return [html, javascript, css]
}

function widthsForStorage([html, javascript, css]) {
  return [html, css, javascript]
}

export function EditorGrid({
  project,
  diagnostics,
  reveal,
  activeEditor,
  onActiveEditorChange,
  onCodeChange,
  onDiagnosticsChange,
  onFormat,
  onRun,
  onEditorBlur,
  editorWidths,
  onEditorWidthsChange,
  workspaceMode,
  labels,
  resolvedTheme,
}) {
  const tabRefs = useRef([])
  const javascriptOnly = workspaceMode === WORKSPACE_MODE_JAVASCRIPT
  const visibleLanguages = javascriptOnly ? ['javascript'] : editorLanguages

  function handleTabKeyDown(event, currentIndex) {
    let nextIndex = null
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % editorLanguages.length
    }
    if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + editorLanguages.length) % editorLanguages.length
    }
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = editorLanguages.length - 1
    if (nextIndex === null) return

    event.preventDefault()
    onActiveEditorChange(editorLanguages[nextIndex])
    tabRefs.current[nextIndex]?.focus()
  }

  function renderEditor(language) {
    const editorDiagnostics = diagnostics.filter(
      (item) => item.source === language,
    )
    const errorCount = editorDiagnostics.filter(
      (item) => item.severity === 'error',
    ).length
    const editorReveal = reveal?.source === language ? reveal : null

    return (
      <section
        key={language}
        className={`editor-grid__panel${
          activeEditor === language ? ' editor-grid__panel--active' : ''
        }`}
        data-language={language}
        id={`editor-panel-${language}`}
        role={javascriptOnly ? 'region' : 'tabpanel'}
        aria-label={javascriptOnly ? labels[language] : undefined}
        aria-labelledby={
          javascriptOnly ? undefined : `editor-tab-${language}`
        }
      >
        <header>
          <h2>{labels[language]}</h2>
          <span aria-label={labels.errors[language]}>{errorCount}</span>
          <button type="button" onClick={() => onFormat(language)}>
            {labels.format}
          </button>
        </header>
        <CodeEditor
          language={language}
          interfaceLanguage={project.language}
          value={project[language]}
          onChange={(value) => onCodeChange(language, value)}
          diagnostics={editorDiagnostics}
          reveal={editorReveal}
          onDiagnosticsChange={(source, items) => {
            if (source === language) onDiagnosticsChange(source, items)
          }}
          onFormat={onFormat}
          onRun={onRun}
          onBlur={onEditorBlur}
          resolvedTheme={resolvedTheme}
        />
      </section>
    )
  }

  return (
    <div
      className={`editor-grid${
        javascriptOnly ? ' editor-grid--javascript' : ''
      }`}
    >
      {!javascriptOnly && (
        <div
          className="editor-grid__tabs"
          role="tablist"
          aria-label={labels.group}
        >
          {editorLanguages.map((language, index) => (
            <button
              key={language}
              ref={(element) => {
                tabRefs.current[index] = element
              }}
              type="button"
              id={`editor-tab-${language}`}
              role="tab"
              aria-selected={activeEditor === language}
              aria-controls={`editor-panel-${language}`}
              tabIndex={activeEditor === language ? 0 : -1}
              onClick={() => onActiveEditorChange(language)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {labels[language]}
            </button>
          ))}
        </div>
      )}

      {javascriptOnly ? (
        <div className="editor-grid__panels editor-grid__panels--single">
          {visibleLanguages.map(renderEditor)}
        </div>
      ) : (
        <ResizablePanelGroup
          className="editor-grid__panels"
          widths={widthsForDisplay(editorWidths)}
          minimumWidths={EDITOR_MIN_WIDTHS}
          defaultWidths={widthsForDisplay(DEFAULT_EDITOR_WIDTHS)}
          labels={labels.resizeEditors}
          onChange={(displayWidths) => {
            onEditorWidthsChange(widthsForStorage(displayWidths))
          }}
        >
          {visibleLanguages.map(renderEditor)}
        </ResizablePanelGroup>
      )}
    </div>
  )
}
