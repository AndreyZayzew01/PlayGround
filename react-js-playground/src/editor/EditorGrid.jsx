import { CodeEditor } from './CodeEditor.jsx'

const editorLanguages = ['html', 'css', 'javascript']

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
  labels,
}) {
  return (
    <div className="editor-grid">
      <div className="editor-grid__tabs" role="tablist" aria-label={labels.group}>
        {editorLanguages.map((language) => (
          <button
            key={language}
            type="button"
            role="tab"
            aria-selected={activeEditor === language}
            aria-controls={`editor-panel-${language}`}
            onClick={() => onActiveEditorChange(language)}
          >
            {labels[language]}
          </button>
        ))}
      </div>

      {editorLanguages.map((language) => {
        const editorDiagnostics = diagnostics.filter((item) => item.source === language)
        const errorCount = editorDiagnostics.filter((item) => item.severity === 'error').length
        const editorReveal = reveal?.source === language ? reveal : null

        return (
          <section
            key={language}
            className={`editor-grid__panel${activeEditor === language ? ' editor-grid__panel--active' : ''}`}
            data-language={language}
            id={`editor-panel-${language}`}
            role="region"
            aria-label={labels[language]}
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
            />
          </section>
        )
      })}
    </div>
  )
}
