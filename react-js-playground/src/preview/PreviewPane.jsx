import {
  useCallback,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react'
import PropTypes from 'prop-types'
import { isPreviewEvent } from './messageProtocol.js'
import { PREVIEW_DOCUMENT } from './previewDocument.js'

function createPreviewBridge() {
  let isReady = false
  let activeSession = null
  let emitEvent = () => {}

  function handleMessage(event) {
    const session = activeSession
    if (
      !session ||
      !isPreviewEvent(event, session.iframeWindow, session.run)
    ) {
      return
    }

    if (event.data.type === 'ready') {
      if (session.hasDeliveredRun) return
      if (session.run) {
        session.hasDeliveredRun = true
        session.iframeWindow.postMessage({
          channel: 'playground',
          type: 'run',
          ...session.run,
        }, '*')
      }
    }

    emitEvent(event.data)
  }

  return {
    setOnEvent(onEvent) {
      emitEvent = onEvent
    },
    bindSession(session) {
      activeSession = session
    },
    clearSession(run) {
      if (activeSession?.run === run) activeSession = null
    },
    subscribe(notify) {
      window.addEventListener('message', handleMessage)
      isReady = true
      notify()
      return () => {
        isReady = false
        window.removeEventListener('message', handleMessage)
      }
    },
    getSnapshot() {
      return isReady
    },
    getServerSnapshot() {
      return false
    },
  }
}

export function PreviewPane({
  run,
  onEvent,
  hidden = false,
  labels,
}) {
  const [bridge] = useState(createPreviewBridge)

  useLayoutEffect(() => {
    bridge.setOnEvent(onEvent)
  }, [bridge, onEvent])

  const isBridgeReady = useSyncExternalStore(
    bridge.subscribe,
    bridge.getSnapshot,
    bridge.getServerSnapshot,
  )
  const [frameGeneration, setFrameGeneration] = useState(0)
  const [isSeparateOpen, setIsSeparateOpen] = useState(false)

  const bindIframe = useCallback((iframe) => {
    if (!iframe) {
      bridge.clearSession(run)
      return
    }

    bridge.bindSession({
      iframe,
      iframeWindow: iframe.contentWindow,
      run,
      hasDeliveredRun: false,
    })
  }, [bridge, run])

  return (
    <section
      className={`preview-pane${isSeparateOpen ? ' preview-pane--fullscreen' : ''}`}
      hidden={hidden}
      role={isSeparateOpen ? 'dialog' : undefined}
      aria-modal={isSeparateOpen ? 'true' : undefined}
      aria-label={
        isSeparateOpen
          ? (labels.openSeparate ?? 'Open separately')
          : undefined
      }
      style={isSeparateOpen ? {
        position: 'fixed',
        inset: '0',
        zIndex: 1000,
        background: '#fff',
      } : undefined}
    >
      <header className="preview-pane__header">
        <h2>{labels.title}</h2>
        <div className="preview-pane__controls">
          <button
            type="button"
            onClick={() => setFrameGeneration((generation) => generation + 1)}
          >
            {labels.reload}
          </button>
          <button
            type="button"
            onClick={() => setIsSeparateOpen((isOpen) => !isOpen)}
          >
            {isSeparateOpen
              ? (labels.close ?? 'Close')
              : (labels.openSeparate ?? 'Open separately')}
          </button>
        </div>
      </header>

      {isBridgeReady && (
        <div key={frameGeneration} className="preview-pane__frame-generation">
          <iframe
            key={run?.runId || 'empty'}
            ref={bindIframe}
            title={labels.title}
            sandbox="allow-scripts"
            srcDoc={PREVIEW_DOCUMENT}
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
  hidden: PropTypes.bool,
  labels: PropTypes.shape({
    title: PropTypes.string.isRequired,
    reload: PropTypes.string.isRequired,
    openSeparate: PropTypes.string,
    close: PropTypes.string,
  }).isRequired,
}
