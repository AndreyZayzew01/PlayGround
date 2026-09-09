import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReactPreviewPane } from './ReactPreviewPane.jsx'

const labels = {
  title: 'React preview',
  frame: 'React runner',
  reload: 'Reload',
  openSeparate: 'Open separately',
  close: 'Close',
  pendingFrame: 'Pending React runner',
  errorTitle: 'React could not render the component',
  openError: 'Open in editor',
  suggestionTitle: 'How to fix it',
}
const run = {
  runId: 'run-1',
  token: 'token-1',
  generation: 1,
  entry: 'src/main.jsx',
  modules: {},
  css: '',
  sources: {},
}

function dispatchRunnerMessage(source, data) {
  window.dispatchEvent(new MessageEvent('message', { source, data }))
}

describe('ReactPreviewPane', () => {
  it('uses the built runner page in a script-only sandbox without srcDoc', () => {
    render(<ReactPreviewPane run={run} onEvent={vi.fn()} labels={labels} />)
    const frame = screen.getByTitle(labels.frame)

    expect(frame).toHaveAttribute('sandbox', 'allow-scripts')
    expect(frame).toHaveAttribute('src', `${import.meta.env.BASE_URL}react-runner.html`)
    expect(frame).not.toHaveAttribute('srcdoc')
  })

  it('queues a successful run until its fresh iframe reports ready', () => {
    const onEvent = vi.fn()
    render(<ReactPreviewPane run={run} onEvent={onEvent} labels={labels} />)
    const frame = screen.getByTitle(labels.frame)
    const postMessage = vi.spyOn(frame.contentWindow, 'postMessage')

    expect(postMessage).not.toHaveBeenCalled()
    dispatchRunnerMessage(frame.contentWindow, {
      channel: 'react-playground', type: 'ready', ...run,
    })

    expect(postMessage).toHaveBeenCalledWith(run, '*')
    expect(onEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'ready' }))
  })

  it('creates a new iframe for every successful run and ignores stale generations', () => {
    const onEvent = vi.fn()
    const view = render(<ReactPreviewPane run={run} onEvent={onEvent} labels={labels} />)
    const first = screen.getByTitle(labels.frame)
    const nextRun = { ...run, runId: 'run-2', token: 'token-2' }
    view.rerender(<ReactPreviewPane run={nextRun} onEvent={onEvent} labels={labels} />)
    const second = screen.getByTitle(labels.frame)

    expect(second).not.toBe(first)
    dispatchRunnerMessage(first.contentWindow, {
      channel: 'react-playground', type: 'console', ...run,
    })
    expect(onEvent).not.toHaveBeenCalled()
    dispatchRunnerMessage(second.contentWindow, {
      channel: 'react-playground', type: 'console', ...nextRun,
    })
    expect(onEvent).toHaveBeenCalledWith(expect.objectContaining({
      type: 'console', runId: nextRun.runId,
    }))
  })

  it('reloads the runner and opens the existing execution separately', () => {
    render(<ReactPreviewPane run={run} onEvent={vi.fn()} labels={labels} />)
    const first = screen.getByTitle(labels.frame)
    fireEvent.click(screen.getByRole('button', { name: labels.reload }))
    expect(screen.getByTitle(labels.frame)).not.toBe(first)

    fireEvent.click(screen.getByRole('button', { name: labels.openSeparate }))
    expect(screen.getByRole('dialog', { name: labels.openSeparate }))
      .toContainElement(screen.getByTitle(labels.frame))
  })

  it('keeps the successful frame visible and shows a detailed error card', async () => {
    const onOpenError = vi.fn()
    const failedRun = {
      ...run,
      runId: 'run-2',
      token: 'token-2',
      generation: 2,
    }
    const error = {
      id: 'src/App.jsx|useref is not defined|4|3',
      source: 'src/App.jsx',
      line: 4,
      column: 3,
      explanation: 'The “useRef” hook is used without importing it from React',
      suggestion: "Add: import { useRef } from 'react'",
      message: 'useRef is not defined',
    }
    const view = render(
      <ReactPreviewPane
        run={run}
        successfulRun={run}
        error={null}
        onEvent={vi.fn()}
        onOpenError={onOpenError}
        labels={labels}
      />,
    )
    const successfulFrame = screen.getByTitle(labels.frame)

    view.rerender(
      <ReactPreviewPane
        run={failedRun}
        successfulRun={run}
        error={error}
        onEvent={vi.fn()}
        onOpenError={onOpenError}
        labels={labels}
      />,
    )

    expect(screen.getByTitle(labels.frame)).toBe(successfulFrame)
    expect(screen.getByTitle(labels.pendingFrame)).toHaveAttribute('aria-hidden', 'true')
    const card = screen.getByRole('alert')
    expect(card).toHaveTextContent(labels.errorTitle)
    expect(card).toHaveTextContent(error.explanation)
    expect(card).toHaveTextContent(error.suggestion)
    expect(card).toHaveTextContent('src/App.jsx:4:3')
    expect(card).toHaveTextContent(error.message)

    fireEvent.click(screen.getByRole('button', { name: labels.openError }))
    expect(onOpenError).toHaveBeenCalledWith(error)
  })
})
