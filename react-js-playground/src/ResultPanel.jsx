import PropTypes from 'prop-types'

export function ResultPanel({ result, error, logs }) {
  const renderResult = () => {
    if (error) return ''
    if (result === null || typeof result === 'undefined') return ''
    if (typeof result === 'object') {
      try {
        return JSON.stringify(result)
      } catch {
        return String(result)
      }
    }
    return String(result)
  }

  return (
    <section className="panel panel-right">
      <div className="panel-section result-section">
        <div className="panel-section-header">
          <h2 className="panel-title">Результат</h2>
          <span className="panel-badge">value</span>
        </div>
        <div className="result-block">{renderResult()}</div>
      </div>

      <div className="panel-section error-section">
        <div className="panel-section-header">
          <h2 className="panel-title">Ошибки</h2>
          <span className="panel-badge badge-error">error</span>
        </div>
        <div className="error-block">{error}</div>
      </div>

      <div className="panel-section console-section">
        <div className="panel-section-header">
          <h2 className="panel-title">Console</h2>
          <span className="panel-badge">logs</span>
        </div>
        <div className="logs-block">
          {logs.map((line, index) => (
            <div key={index}>{line}</div>
          ))}
        </div>
      </div>
    </section>
  )
}

ResultPanel.propTypes = {
  result: PropTypes.any,
  error: PropTypes.string,
  logs: PropTypes.arrayOf(PropTypes.string).isRequired,
}


