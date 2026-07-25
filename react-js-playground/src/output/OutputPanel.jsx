import { useState } from 'react'
import { t } from '../i18n/i18n.js'

const tabs = ['console', 'errors', 'result']

function serializeValue(value) {
  if (typeof value === 'string') return value
  if (value === undefined) return 'undefined'
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function OutputPanel({
  language,
  logs,
  diagnostics,
  result,
  onOpenDiagnostic,
}) {
  const [activeTab, setActiveTab] = useState('console')
  const labels = {
    console: t(language, 'output.console'),
    errors: t(language, 'output.errors'),
    result: t(language, 'output.result'),
  }

  return (
    <section className="output-panel">
      <div role="tablist" aria-label="Output">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            id={`output-tab-${tab}`}
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls={`output-panel-${tab}`}
            onClick={() => setActiveTab(tab)}
          >
            {labels[tab]}
            {tab === 'errors' && diagnostics.length > 0
              ? ` (${diagnostics.length})`
              : ''}
          </button>
        ))}
      </div>

      <section
        id="output-panel-console"
        role="tabpanel"
        aria-labelledby="output-tab-console"
        aria-label={labels.console}
        hidden={activeTab !== 'console'}
      >
        {logs.length === 0 ? (
          <p>{t(language, 'output.emptyConsole')}</p>
        ) : (
          <ol>
            {logs.map((log, index) => (
              <li key={index} data-level={log.level}>
                {log.args.map(serializeValue).join(' ')}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section
        id="output-panel-errors"
        role="tabpanel"
        aria-labelledby="output-tab-errors"
        aria-label={labels.errors}
        hidden={activeTab !== 'errors'}
      >
        {diagnostics.length === 0 ? (
          <p>{t(language, 'output.emptyErrors')}</p>
        ) : (
          <ul>
            {diagnostics.map((diagnostic) => (
              <li key={diagnostic.id}>
                <button type="button" onClick={() => onOpenDiagnostic(diagnostic)}>
                  <span>{diagnostic.explanation}</span>
                  {diagnostic.count > 1 && <span>×{diagnostic.count}</span>}
                  <small>{diagnostic.message}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        id="output-panel-result"
        role="tabpanel"
        aria-labelledby="output-tab-result"
        aria-label={labels.result}
        hidden={activeTab !== 'result'}
      >
        {result === null ? (
          <p>{t(language, 'output.emptyResult')}</p>
        ) : (
          <pre>{JSON.stringify(result, null, 2) ?? 'undefined'}</pre>
        )}
      </section>
    </section>
  )
}
