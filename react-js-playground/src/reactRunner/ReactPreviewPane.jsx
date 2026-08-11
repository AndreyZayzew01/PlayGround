import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import PropTypes from 'prop-types'
import { isReactRunnerEvent } from './reactMessageProtocol.js'

function createReactPreviewBridge() {
  let listening = false
  let session = null
  let emitEvent = () => {}

  function handleMessage(event) {
    if (!session || !isReactRunnerEvent(event, session.iframeWindow, session.run)) return
    if (event.data.type === 'ready' && !session.hasDeliveredRun) {
      session.hasDeliveredRun = true
      session.iframeWindow.postMessage(session.run, '*')
    }
    emitEvent(event.data)
  }

  return {
    setOnEvent(onEvent) {
      emitEvent = onEvent
    },
    bindSession(nextSession) {
      session = nextSession
    },
    clearSession(run) {
      if (session?.run === run) session = null
    },
    subscribe(notify) {
      window.addEventListener('message', handleMessage)
      listening = true
      notify()
      return () => {
        listening = false
        window.removeEventListener('message', handleMessage)
      }
    },
    getSnapshot() {
      return listening
    },
    getServerSnapshot() {
      return false
    },
  }
}

function sameRun(left, right) {
  return Boolean(
    left && right &&
    left.runId === right.runId &&
    left.token === right.token &&
    left.generation === right.generation,
  )
}

function RunnerFrame({ run, onEvent, title, hidden }) {
  const [bridge] = useState(createReactPreviewBridge)
  const isBridgeReady = useSyncExternalStore(
    bridge.subscribe,
    bridge.getSnapshot,
    bridge.getServerSnapshot,
  )

  useLayoutEffect(() => {
    bridge.setOnEvent(onEvent)
  }, [bridge, onEvent])

  const bindIframe = useCallback((iframe) => {
    if (!iframe) {
      bridge.clearSession(run)
      return
    }
    bridge.bindSession({
      iframeWindow: iframe.contentWindow,
      run,
      hasDeliveredRun: false,
    })
  }, [bridge, run])

  return isBridgeReady ? (
    <iframe
      ref={bindIframe}
      title={title}
      aria-hidden={hidden ? 'true' : undefined}
      className={hidden ? 'react-preview-pane__pending-frame' : undefined}
      sandbox="allow-scripts"
      src={`${import.meta.env.BASE_URL}react-runner.html`}
    />
  ) : null
}

export function ReactPreviewPane({
  run,
  successfulRun = null,
  error = null,
  onEvent,
  onOpenError = () => {},
  hidden = false,
  labels,
}) {
  const [reloadGeneration, setReloadGeneration] = useState(0)
  const [isSeparateOpen, setIsSeparateOpen] = useState(false)
  const displayedRun = successfulRun ?? run
  const pendingRun = run && !sameRun(run, displayedRun) ? run : null
  const location = error?.source
    ? `${error.source}${error.line ? `:${error.line}${error.column ? `:${error.column}` : ''}` : ''}`
    : null

  return (
    <section
      className={`preview-pane react-preview-pane${isSeparateOpen ? ' preview-pane--fullscreen' : ''}`}
      hidden={hidden}
      role={isSeparateOpen ? 'dialog' : undefined}
      aria-modal={isSeparateOpen ? 'true' : undefined}
      aria-label={isSeparateOpen ? labels.openSeparate : undefined}
    >
      <header className="preview-pane__header">
        <h2>{labels.title}</h2>
        <div className="preview-pane__controls">
          <button type="button" onClick={() => setReloadGeneration((value) => value + 1)}>
            {labels.reload}
          </button>
          <button type="button" onClick={() => setIsSeparateOpen((value) => !value)}>
            {isSeparateOpen ? labels.close : labels.openSeparate}
          </button>
        </div>
      </header>
      <div className="preview-pane__frame-generation">
        {displayedRun && (
          <RunnerFrame
            key={`${displayedRun.runId}-${displayedRun.generation}-${reloadGeneration}`}
            run={displayedRun}
            onEvent={onEvent}
            title={labels.frame}
            hidden={false}
          />
        )}
        {!displayedRun && (
          <iframe
            title={labels.frame}
            sandbox="allow-scripts"
            src={`${import.meta.env.BASE_URL}react-runner.html`}
          />
        )}
        {pendingRun && (
          <RunnerFrame
            key={`${pendingRun.runId}-${pendingRun.generation}-${reloadGeneration}`}
            run={pendingRun}
            onEvent={onEvent}
            title={labels.pendingFrame}
            hidden
          />
        )}
        {error && (
          <div className="react-preview-error" role="alert">
            <strong>{labels.errorTitle}</strong>
            <p>{error.explanation}</p>
            {location && <small>{location}</small>}
            <code>{error.message}</code>
            {error.suggestion && (
              <div className="react-preview-error__suggestion">
                <span>{labels.suggestionTitle}</span>
                <code>{error.suggestion}</code>
              </div>
            )}
            <button type="button" onClick={() => onOpenError(error)}>
              {labels.openError}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

const runShape = PropTypes.shape({
    runId: PropTypes.string.isRequired,
    token: PropTypes.string.isRequired,
    generation: PropTypes.number.isRequired,
    entry: PropTypes.string.isRequired,
    modules: PropTypes.object.isRequired,
    css: PropTypes.string.isRequired,
    sources: PropTypes.object.isRequired,
  })

RunnerFrame.propTypes = {
  run: runShape.isRequired,
  onEvent: PropTypes.func.isRequired,
  title: PropTypes.string.isRequired,
  hidden: PropTypes.bool.isRequired,
}

ReactPreviewPane.propTypes = {
  run: runShape,
  successfulRun: runShape,
  error: PropTypes.shape({
    source: PropTypes.string,
    line: PropTypes.number,
    column: PropTypes.number,
    explanation: PropTypes.string.isRequired,
    suggestion: PropTypes.string,
    message: PropTypes.string.isRequired,
  }),
  onEvent: PropTypes.func.isRequired,
  onOpenError: PropTypes.func,
  hidden: PropTypes.bool,
  labels: PropTypes.shape({
    title: PropTypes.string.isRequired,
    frame: PropTypes.string.isRequired,
    reload: PropTypes.string.isRequired,
    openSeparate: PropTypes.string.isRequired,
    close: PropTypes.string.isRequired,
    pendingFrame: PropTypes.string.isRequired,
    errorTitle: PropTypes.string.isRequired,
    openError: PropTypes.string.isRequired,
    suggestionTitle: PropTypes.string.isRequired,
  }).isRequired,
}
