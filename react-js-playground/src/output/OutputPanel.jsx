import { useRef, useState } from 'react'
import { t } from '../i18n/i18n.js'

const allTabs = ['console', 'errors', 'result']

function serializeValue(value) {
  if (typeof value === 'string') return value
  if (value === undefined) return 'undefined'
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function quoteString(value) {
  let result = '"'
  for (const character of value) {
    const codePoint = character.codePointAt(0)
    if (character === '"') result += '\\"'
    else if (character === '\\') result += '\\\\'
    else if (character === '\b') result += '\\b'
    else if (character === '\f') result += '\\f'
    else if (character === '\n') result += '\\n'
    else if (character === '\r') result += '\\r'
    else if (character === '\t') result += '\\t'
    else if (codePoint < 0x20) result += `\\u${codePoint.toString(16).padStart(4, '0')}`
    else result += character
  }
  return `${result}"`
}

function formatResultValue(value, indentation = 0, ancestors = new WeakSet()) {
  if (value === null) return 'null'
  if (typeof value === 'string') return quoteString(value)
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'NaN'
    if (value === Number.POSITIVE_INFINITY) return 'Infinity'
    if (value === Number.NEGATIVE_INFINITY) return '-Infinity'
    if (Object.is(value, -0)) return '-0'
    return String(value)
  }
  if (typeof value === 'bigint') return `${value}n`
  if (typeof value === 'boolean' || typeof value === 'undefined') return String(value)
  if (typeof value === 'symbol' || typeof value === 'function') {
    try {
      return quoteString(String(value))
    } catch {
      return quoteString('[Unserializable value]')
    }
  }
  if (ancestors.has(value)) return quoteString('[Circular]')

  ancestors.add(value)
  try {
    const nextIndentation = indentation + 2
    const padding = ' '.repeat(nextIndentation)
    const closingPadding = ' '.repeat(indentation)
    if (Array.isArray(value)) {
      if (value.length === 0) return '[]'
      return `[\n${value
        .map((item) => `${padding}${formatResultValue(item, nextIndentation, ancestors)}`)
        .join(',\n')}\n${closingPadding}]`
    }

    const keys = Object.keys(value).sort()
    if (keys.length === 0) return '{}'
    const entries = keys.map((key) => {
      let property
      try {
        property = formatResultValue(value[key], nextIndentation, ancestors)
      } catch {
        property = quoteString('[Unserializable value]')
      }
      return `${padding}${quoteString(key)}: ${property}`
    })
    return `{\n${entries.join(',\n')}\n${closingPadding}}`
  } catch {
    return quoteString('[Unserializable value]')
  } finally {
    ancestors.delete(value)
  }
}

export function OutputPanel({
  language,
  groupLabel,
  logs,
  diagnostics,
  result,
  visibleTabs = allTabs,
  errorActivationKey = null,
  onOpenDiagnostic,
}) {
  const [activeTab, setActiveTab] = useState('console')
  const [dismissedErrorActivationKey, setDismissedErrorActivationKey] = useState(null)
  const tabRefs = useRef([])
  const tabs = allTabs.filter((tab) => visibleTabs.includes(tab))
  const shouldActivateErrors = Boolean(
    errorActivationKey &&
    errorActivationKey !== dismissedErrorActivationKey &&
    tabs.includes('errors'),
  )
  const selectedTab = shouldActivateErrors
    ? 'errors'
    : tabs.includes(activeTab) ? activeTab : tabs[0] ?? null
  const labels = {
    console: t(language, 'output.console'),
    errors: t(language, 'output.errors'),
    result: t(language, 'output.result'),
  }
  function selectTab(tab) {
    setDismissedErrorActivationKey(errorActivationKey)
    setActiveTab(tab)
  }

  function handleTabKeyDown(event, currentIndex) {
    let nextIndex = null
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length
    if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = tabs.length - 1
    if (nextIndex === null) return

    event.preventDefault()
    selectTab(tabs[nextIndex])
    tabRefs.current[nextIndex]?.focus()
  }

  return (
    <section className="output-panel">
      <div role="tablist" aria-label={groupLabel}>
        {tabs.map((tab, index) => (
          <button
            key={tab}
            ref={(element) => {
              tabRefs.current[index] = element
            }}
            type="button"
            id={`output-tab-${tab}`}
            role="tab"
            aria-selected={selectedTab === tab}
            aria-controls={`output-panel-${tab}`}
            tabIndex={selectedTab === tab ? 0 : -1}
            onClick={() => selectTab(tab)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            {labels[tab]}
            {tab === 'errors' && diagnostics.length > 0
              ? ` (${diagnostics.length})`
              : ''}
          </button>
        ))}
      </div>

      {tabs.includes('console') && <section
        id="output-panel-console"
        role="tabpanel"
        aria-labelledby="output-tab-console"
        aria-label={labels.console}
        hidden={selectedTab !== 'console'}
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
      </section>}

      {tabs.includes('errors') && <section
        id="output-panel-errors"
        role="tabpanel"
        aria-labelledby="output-tab-errors"
        aria-label={labels.errors}
        hidden={selectedTab !== 'errors'}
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
      </section>}

      {tabs.includes('result') && <section
        id="output-panel-result"
        role="tabpanel"
        aria-labelledby="output-tab-result"
        aria-label={labels.result}
        hidden={selectedTab !== 'result'}
      >
        {result === null ? (
          <p>{t(language, 'output.emptyResult')}</p>
        ) : (
          <pre>{formatResultValue(result)}</pre>
        )}
      </section>}
    </section>
  )
}
