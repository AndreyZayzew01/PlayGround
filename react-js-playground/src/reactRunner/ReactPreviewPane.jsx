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

export function ReactPreviewPane({ run, onEvent, hidden = false, labels }) {
  const [bridge] = useState(createReactPreviewBridge)
  const [reloadGeneration, setReloadGeneration] = useState(0)
  const [isSeparateOpen, setIsSeparateOpen] = useState(false)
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
      {isBridgeReady && (
        <div key={`${run?.runId ?? 'empty'}-${run?.generation ?? 0}-${reloadGeneration}`} className="preview-pane__frame-generation">
          <iframe
            ref={bindIframe}
            title={labels.frame}
            sandbox="allow-scripts"
            src={`${import.meta.env.BASE_URL}react-runner.html`}
          />
        </div>
      )}
    </section>
  )
}

ReactPreviewPane.propTypes = {
  run: PropTypes.shape({
    runId: PropTypes.string.isRequired,
    token: PropTypes.string.isRequired,
    generation: PropTypes.number.isRequired,
    entry: PropTypes.string.isRequired,
    modules: PropTypes.object.isRequired,
    css: PropTypes.string.isRequired,
    sources: PropTypes.object.isRequired,
  }),
  onEvent: PropTypes.func.isRequired,
  hidden: PropTypes.bool,
  labels: PropTypes.shape({
    title: PropTypes.string.isRequired,
    frame: PropTypes.string.isRequired,
    reload: PropTypes.string.isRequired,
    openSeparate: PropTypes.string.isRequired,
    close: PropTypes.string.isRequired,
  }).isRequired,
}
