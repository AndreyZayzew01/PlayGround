import { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { isPreviewEvent } from './messageProtocol.js'
import { PREVIEW_DOCUMENT } from './previewDocument.js'

export function PreviewPane({
  run,
  onEvent,
  labels,
  allowSeparate = true,
}) {
  const iframeRef = useRef(null)
  const deliveredRunRef = useRef({ iframeWindow: null, runId: null })
  const [frameGeneration, setFrameGeneration] = useState(0)
  const [isSeparateOpen, setIsSeparateOpen] = useState(false)

  useEffect(() => {
    function handleMessage(event) {
      const iframeWindow = iframeRef.current?.contentWindow
      if (!isPreviewEvent(event, iframeWindow, run)) return

      if (event.data.type === 'ready') {
        if (run) {
          const deliveredRun = deliveredRunRef.current
          if (
            deliveredRun.iframeWindow === iframeWindow &&
            deliveredRun.runId === run.runId
          ) {
            return
          }
          deliveredRunRef.current = { iframeWindow, runId: run.runId }
          iframeWindow.postMessage({
            channel: 'playground',
            type: 'run',
            ...run,
          }, '*')
        }
      }

      onEvent(event.data)
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [frameGeneration, onEvent, run])

  return (
    <section className="preview-pane">
      <header className="preview-pane__header">
        <h2>{labels.title}</h2>
        <div className="preview-pane__controls">
          <button
            type="button"
            onClick={() => setFrameGeneration((generation) => generation + 1)}
          >
            {labels.reload}
          </button>
          {allowSeparate && (
            <button type="button" onClick={() => setIsSeparateOpen(true)}>
              {labels.openSeparate ?? 'Open separately'}
            </button>
          )}
        </div>
      </header>

      <div key={frameGeneration} className="preview-pane__frame-generation">
        <iframe
          key={run?.runId || 'empty'}
          ref={iframeRef}
          title={labels.title}
          sandbox="allow-scripts"
          srcDoc={PREVIEW_DOCUMENT}
        />
      </div>

      {isSeparateOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={labels.openSeparate ?? 'Open separately'}
          className="preview-pane__modal"
          style={{
            position: 'fixed',
            inset: '0',
            zIndex: 1000,
            background: '#fff',
          }}
        >
          <button
            type="button"
            className="preview-pane__modal-close"
            onClick={() => setIsSeparateOpen(false)}
          >
            {labels.close ?? 'Close'}
          </button>
          <PreviewPane
            run={run}
            onEvent={onEvent}
            labels={labels}
            allowSeparate={false}
          />
        </div>
      )}
    </section>
  )
}

PreviewPane.propTypes = {
  run: PropTypes.shape({
    runId: PropTypes.string.isRequired,
    token: PropTypes.string.isRequired,
    html: PropTypes.string.isRequired,
    css: PropTypes.string.isRequired,
    javascript: PropTypes.string.isRequired,
    guardIdentifier: PropTypes.string.isRequired,
    timeoutMs: PropTypes.number.isRequired,
  }),
  onEvent: PropTypes.func.isRequired,
  labels: PropTypes.shape({
    title: PropTypes.string.isRequired,
    reload: PropTypes.string.isRequired,
    openSeparate: PropTypes.string,
    close: PropTypes.string,
  }).isRequired,
  allowSeparate: PropTypes.bool,
}
