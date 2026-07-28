import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PreviewPane } from './PreviewPane.jsx'
import { PREVIEW_DOCUMENT } from './previewDocument.js'

const labels = {
  title: 'Preview',
  reload: 'Reload',
  openSeparate: 'Open separately',
  close: 'Close',
}

const run = {
  runId: 'run-1',
  token: 'token-1',
  html: '<main>Payload marker</main>',
  css: 'main { color: green; }',
  javascript: '2 + 3',
  guardIdentifier: '__playgroundGuard_1',
  timeoutMs: 2000,
}

function dispatchPreviewMessage(source, data) {
  window.dispatchEvent(new MessageEvent('message', { source, data }))
}

describe('PreviewPane', () => {
  it('installs the message listener before creating the iframe', () => {
    const order = []
    const originalAddEventListener = window.addEventListener
    const originalCreateElement = document.createElement
    const addEventListener = vi
      .spyOn(window, 'addEventListener')
      .mockImplementation(function (type, listener, options) {
        if (type === 'message') order.push('listener')
        return originalAddEventListener.call(this, type, listener, options)
      })
    const createElement = vi
      .spyOn(document, 'createElement')
      .mockImplementation(function (tagName, options) {
        if (tagName === 'iframe') order.push('iframe')
        return originalCreateElement.call(this, tagName, options)
      })

    try {
      render(<PreviewPane run={run} onEvent={vi.fn()} labels={labels} />)
      expect(order.indexOf('listener')).toBeLessThan(order.indexOf('iframe'))
    } finally {
      addEventListener.mockRestore()
      createElement.mockRestore()
    }
  })

  it('renders a constant script-only sandbox without embedding the run', () => {
    render(<PreviewPane run={run} onEvent={vi.fn()} labels={labels} />)
    const frame = screen.getByTitle('Preview')

    expect(frame).toHaveAttribute('sandbox', 'allow-scripts')
    expect(frame).not.toHaveAttribute(
      'sandbox',
      expect.stringContaining('allow-same-origin'),
    )
    expect(frame).toHaveAttribute('srcdoc', PREVIEW_DOCUMENT)
    expect(frame.getAttribute('srcdoc')).not.toContain('Payload marker')
  })

  it('delivers the active run once after ready and forwards valid events', () => {
    const onEvent = vi.fn()
    render(<PreviewPane run={run} onEvent={onEvent} labels={labels} />)
    const frameWindow = screen.getByTitle('Preview').contentWindow
    const postMessage = vi.spyOn(frameWindow, 'postMessage')
    const ready = { channel: 'playground', type: 'ready' }

    dispatchPreviewMessage(frameWindow, ready)
    dispatchPreviewMessage(frameWindow, ready)

    expect(postMessage).toHaveBeenCalledTimes(1)
    expect(postMessage).toHaveBeenCalledWith({
      channel: 'playground',
      type: 'run',
      ...run,
    }, '*')
    expect(onEvent).toHaveBeenCalledTimes(1)
    expect(onEvent).toHaveBeenCalledWith(ready)

    const consoleEvent = {
      channel: 'playground',
      type: 'console',
      runId: run.runId,
      token: run.token,
      level: 'log',
      args: ['hello'],
    }
    dispatchPreviewMessage(frameWindow, consoleEvent)
    expect(onEvent).toHaveBeenLastCalledWith(consoleEvent)
  })

  it('does not redeliver credentials when callback identity changes', () => {
    const firstOnEvent = vi.fn()
    const secondOnEvent = vi.fn()
    const view = render(
      <PreviewPane run={run} onEvent={firstOnEvent} labels={labels} />,
    )
    const frameWindow = screen.getByTitle('Preview').contentWindow
    const postMessage = vi.spyOn(frameWindow, 'postMessage')
    const ready = { channel: 'playground', type: 'ready' }

    dispatchPreviewMessage(frameWindow, ready)
    view.rerender(
      <PreviewPane run={run} onEvent={secondOnEvent} labels={labels} />,
    )
    dispatchPreviewMessage(frameWindow, ready)

    expect(postMessage).toHaveBeenCalledTimes(1)
    expect(firstOnEvent).toHaveBeenCalledWith(ready)
    expect(secondOnEvent).not.toHaveBeenCalled()
  })

  it('binds an immediate ready after a run change to the new frame and run', () => {
    let installedHandler = null
    const originalAddEventListener = window.addEventListener
    const addEventListener = vi
      .spyOn(window, 'addEventListener')
      .mockImplementation(function (type, listener, options) {
        if (type === 'message' && installedHandler === null) {
          installedHandler = listener
        }
        return originalAddEventListener.call(this, type, listener, options)
      })
    const nextRun = {
      ...run,
      runId: 'run-2',
      token: 'token-2',
      html: '<main>Second run</main>',
    }

    try {
      const view = render(
        <PreviewPane run={run} onEvent={vi.fn()} labels={labels} />,
      )
      view.rerender(
        <PreviewPane run={nextRun} onEvent={vi.fn()} labels={labels} />,
      )
      const frameWindow = screen.getByTitle('Preview').contentWindow
      const postMessage = vi.spyOn(frameWindow, 'postMessage')

      installedHandler(new MessageEvent('message', {
        source: frameWindow,
        data: { channel: 'playground', type: 'ready' },
      }))

      expect(postMessage).toHaveBeenCalledTimes(1)
      expect(postMessage).toHaveBeenCalledWith({
        channel: 'playground',
        type: 'run',
        ...nextRun,
      }, '*')
    } finally {
      addEventListener.mockRestore()
    }
  })

  it('rejects forged and stale messages', () => {
    const onEvent = vi.fn()
    render(<PreviewPane run={run} onEvent={onEvent} labels={labels} />)
    const frameWindow = screen.getByTitle('Preview').contentWindow
    const validData = {
      channel: 'playground',
      type: 'result',
      runId: run.runId,
      token: run.token,
      value: 5,
    }

    dispatchPreviewMessage({}, validData)
    dispatchPreviewMessage(frameWindow, { ...validData, runId: 'stale' })
    dispatchPreviewMessage(frameWindow, { ...validData, token: 'wrong' })
    dispatchPreviewMessage(frameWindow, { ...validData, type: 'run' })

    expect(onEvent).not.toHaveBeenCalled()
  })

  it('removes its message listener when unmounted', () => {
    const onEvent = vi.fn()
    const view = render(
      <PreviewPane run={run} onEvent={onEvent} labels={labels} />,
    )
    const frameWindow = screen.getByTitle('Preview').contentWindow

    view.unmount()
    dispatchPreviewMessage(frameWindow, {
      channel: 'playground',
      type: 'complete',
      runId: run.runId,
      token: run.token,
    })

    expect(onEvent).not.toHaveBeenCalled()
  })

  it('reloads the iframe with the same immutable document and run', () => {
    render(<PreviewPane run={run} onEvent={vi.fn()} labels={labels} />)
    const firstFrame = screen.getByTitle('Preview')

    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))

    const reloadedFrame = screen.getByTitle('Preview')
    expect(reloadedFrame).not.toBe(firstFrame)
    expect(reloadedFrame).toHaveAttribute('srcdoc', PREVIEW_DOCUMENT)
    expect(reloadedFrame).toHaveAttribute('sandbox', 'allow-scripts')
  })

  it('fullscreens the existing iframe without a second execution stream', () => {
    const open = vi.spyOn(window, 'open')
    render(<PreviewPane run={run} onEvent={vi.fn()} labels={labels} />)
    const frame = screen.getByTitle('Preview')
    expect(screen.getAllByTitle('Preview')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Open separately' }))

    const dialog = screen.getByRole('dialog', { name: 'Open separately' })
    expect(dialog).toHaveStyle({
      position: 'fixed',
      inset: '0',
    })
    expect(screen.getAllByTitle('Preview')).toHaveLength(1)
    expect(screen.getByTitle('Preview')).toBe(frame)
    expect(dialog).toContainElement(frame)
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts')
    expect(open).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getAllByTitle('Preview')).toHaveLength(1)
    expect(screen.getByTitle('Preview')).toBe(frame)
  })
})
