import { EditorView } from '@codemirror/view'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'
import * as FormatSourceModule from './editor/formatSource.js'
import { createProjectArchive } from './export/projectArchive.js'
import { buildProjectExportFiles } from './export/projectExport.js'
import { t } from './i18n/i18n.js'
import { createDefaultProject } from './project/defaultProject.js'
import { STORAGE_KEY } from './project/projectStorage.js'
import { THEME_STORAGE_KEY } from './theme/themeStorage.js'

const MOBILE_MEDIA_QUERY = '(max-width: 899px)'

if (!Range.prototype.getClientRects) {
  Object.defineProperty(Range.prototype, 'getClientRects', { value: () => [] })
}

function seedProject(overrides = {}) {
  const project = { ...createDefaultProject('en'), autoRun: false, ...overrides }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project))
  return project
}

function stubMobileViewport() {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: true,
    media: MOBILE_MEDIA_QUERY,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })))
}

function editorView(language) {
  return EditorView.findFromDOM(
    screen.getByLabelText(`${language.toUpperCase()} code editor`),
  )
}

function replaceEditor(language, value) {
  const view = editorView(language)
  act(() => {
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value },
    })
  })
}

function dispatchPreviewMessage(frame, data) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', {
      source: frame.contentWindow,
      data,
    }))
  })
}

function dispatchPointerEvent(element, type, init) {
  const event = new MouseEvent(type, {
    bubbles: true,
    button: init.button ?? 0,
    clientX: init.clientX,
    clientY: init.clientY,
  })
  Object.defineProperty(event, 'pointerId', { value: init.pointerId })
  fireEvent(element, event)
}

function acceptRun(frame) {
  const postMessage = vi.spyOn(frame.contentWindow, 'postMessage')
  dispatchPreviewMessage(frame, { channel: 'playground', type: 'ready' })
  const runMessage = postMessage.mock.calls
    .map(([message]) => message)
    .find((message) => message.type === 'run')
  expect(runMessage).toBeDefined()
  return runMessage
}

function emitRunEvent(frame, run, details) {
  dispatchPreviewMessage(frame, {
    channel: 'playground',
    runId: run.runId,
    token: run.token,
    ...details,
  })
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

describe('App orchestration', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('prepares a manual run and displays real preview console, diagnostics, and result events', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({
      html: '<main onclick="bad()"><script>bad()</script>Ready</main>',
      javascript: 'const value = 2\nwhile (false) value += 1\nvalue + 3',
    })
    render(<App />)
    const emptyFrame = screen.getByTitle('Preview')

    await user.click(screen.getByRole('button', { name: 'Run' }))

    const frame = screen.getByTitle('Preview')
    expect(frame).not.toBe(emptyFrame)
    const run = acceptRun(frame)
    expect(run.html).toContain('<main>Ready</main>')
    expect(run.html).not.toContain('onclick')
    expect(run.html).not.toContain('<script')
    expect(run.javascript).toContain(`${run.guardIdentifier}()`)
    expect(run.javascript).not.toContain('__PLAYGROUND_TIMEOUT__')
    expect(run.javascript).toContain('return (value + 3)')

    emitRunEvent(frame, run, {
      type: 'console',
      level: 'log',
      args: ['same'],
    })
    emitRunEvent(frame, run, {
      type: 'console',
      level: 'log',
      args: ['same'],
    })
    emitRunEvent(frame, run, {
      type: 'runtime-error',
      name: 'ReferenceError',
      message: 'user is not defined',
      line: 2,
      column: 1,
      stack: null,
    })
    emitRunEvent(frame, run, {
      type: 'result',
      value: { answer: 5 },
    })

    const consolePanel = screen.getByRole('tabpanel', { name: 'Console' })
    expect(within(consolePanel).getAllByRole('listitem')).toHaveLength(2)

    await user.click(screen.getByRole('tab', { name: /Errors/ }))
    expect(screen.getByText('Script elements must be moved to the JavaScript editor'))
      .toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /user/ }))
    expect(screen.getByRole('tab', { name: 'JavaScript' }))
      .toHaveAttribute('aria-selected', 'true')
    expect(editorView('javascript').state.selection.main.from).toBeGreaterThan(0)

    await user.click(screen.getByRole('tab', { name: 'Result' }))
    expect(JSON.parse(screen.getByRole('tabpanel', { name: 'Result' }).textContent))
      .toEqual({ answer: 5 })
  })

  it('switches to JavaScript-only mode and restores the web workspace', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({
      html: '<main>Saved HTML</main>',
      css: 'main { color: red; }',
      javascript: 'console.log("algorithm")',
      editorWidths: [20, 30, 50],
      previewWidth: 61,
    })
    const view = render(<App />)

    await user.click(screen.getByRole('radio', { name: 'JS' }))

    expect(screen.getByLabelText('JAVASCRIPT code editor')).toBeInTheDocument()
    expect(screen.queryByLabelText('HTML code editor')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('CSS code editor')).not.toBeInTheDocument()
    expect(screen.getByTitle('Preview')).not.toBeVisible()
    expect(view.container.querySelector('.app-output'))
      .toHaveClass('app-output--javascript')
    expect(screen.getByRole('separator', { name: 'Resize editors' }))
      .toBeVisible()
    expect(screen.getByRole('tabpanel', { name: 'Console' })).toBeVisible()

    await user.click(screen.getByRole('radio', { name: 'Web' }))

    expect(editorView('html').state.doc.toString()).toBe('<main>Saved HTML</main>')
    expect(editorView('css').state.doc.toString()).toBe('main { color: red; }')
    expect(editorView('javascript').state.doc.toString())
      .toBe('console.log("algorithm")')
    act(() => vi.advanceTimersByTime(300))
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY))
    expect(saved.editorWidths).toEqual([20, 30, 50])
    expect(saved.previewWidth).toBe(61)
  })

  it('restores JavaScript-only mode from local storage', () => {
    seedProject({ workspaceMode: 'javascript', activeEditor: 'javascript' })
    render(<App />)

    expect(screen.getByRole('radio', { name: 'JS' }))
      .toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('JAVASCRIPT code editor')).toBeInTheDocument()
    expect(screen.queryByLabelText('HTML code editor')).not.toBeInTheDocument()
  })

  it('formats only JavaScript through Format all in JavaScript mode', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const formatSource = vi.spyOn(FormatSourceModule, 'formatSource')
    seedProject({
      workspaceMode: 'javascript',
      activeEditor: 'javascript',
      html: '<main><span>keep</span></main>',
      css: 'main{color:red}',
      javascript: 'const value={answer:42}',
    })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Format all' }))
    await waitFor(() => expect(formatSource).toHaveBeenCalledTimes(1))

    expect(formatSource).toHaveBeenCalledWith(
      'javascript',
      'const value={answer:42}',
    )
  })

  it('keeps the selected workspace mode after reset', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ workspaceMode: 'javascript', activeEditor: 'javascript' })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Settings' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))

    expect(screen.getByRole('radio', { name: 'JS' }))
      .toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('JAVASCRIPT code editor')).toBeInTheDocument()
  })

  it('receives console events while the preview is hidden', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({
      workspaceMode: 'javascript',
      activeEditor: 'javascript',
      javascript: 'console.log("visible output")',
    })
    render(<App />)

    expect(screen.getByTitle('Preview')).not.toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Run' }))
    const frame = screen.getByTitle('Preview')
    expect(frame).not.toBeVisible()
    const acceptedRun = acceptRun(frame)
    emitRunEvent(frame, acceptedRun, {
      type: 'console',
      level: 'log',
      args: ['visible output'],
    })

    expect(screen.getByText('visible output')).toBeInTheDocument()
  })

  it('waits 600 ms after a code change before autorunning', () => {
    seedProject({ autoRun: true })
    render(<App />)
    const emptyFrame = screen.getByTitle('Preview')

    replaceEditor('html', '<main>Changed</main>')
    act(() => vi.advanceTimersByTime(599))
    expect(screen.getByTitle('Preview')).toBe(emptyFrame)

    act(() => vi.advanceTimersByTime(1))
    const runFrame = screen.getByTitle('Preview')
    expect(runFrame).not.toBe(emptyFrame)
    expect(acceptRun(runFrame).html).toBe('<main>Changed</main>')
  })

  it('does not autorun code changes when autorun is disabled', () => {
    seedProject({ autoRun: false })
    render(<App />)
    const emptyFrame = screen.getByTitle('Preview')

    replaceEditor('html', '<main>Changed</main>')
    act(() => vi.advanceTimersByTime(1000))

    expect(screen.getByTitle('Preview')).toBe(emptyFrame)
  })

  it('writes the latest versioned project after 300 ms', () => {
    seedProject()
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    render(<App />)

    replaceEditor('css', 'body { color: purple; }')
    act(() => vi.advanceTimersByTime(299))
    expect(setItem).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(1))
    expect(setItem).toHaveBeenCalledOnce()
    const saved = JSON.parse(setItem.mock.calls[0][1])
    expect(saved).toMatchObject({
      version: 2,
      css: 'body { color: purple; }',
      language: 'en',
    })
    expect(screen.getByText(t('en', 'toolbar.saved'))).toBeInTheDocument()
  })

  it('keeps persisted desktop widths unchanged during mobile resize events', () => {
    const persistedWidths = {
      editorWidths: [10, 45, 45],
      previewWidth: 10,
    }
    seedProject(persistedWidths)
    stubMobileViewport()
    vi.stubGlobal('ResizeObserver', undefined)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      bottom: 900,
      height: 400,
      left: 0,
      right: 984,
      top: 500,
      width: 984,
      x: 0,
      y: 500,
      toJSON: () => ({}),
    })
    const setItem = vi.spyOn(Storage.prototype, 'setItem')

    render(<App />)
    fireEvent(window, new Event('resize'))
    act(() => vi.advanceTimersByTime(300))

    const saved = JSON.parse(setItem.mock.calls.at(-1)[1])
    expect(saved).toMatchObject(persistedWidths)
  })

  it('exposes a horizontal separator and adjusts the split with the keyboard', () => {
    seedProject({ splitRatio: 55 })
    render(<App />)
    const separator = screen.getByRole('separator', { name: 'Resize editors' })

    expect(separator).toHaveAttribute('aria-orientation', 'horizontal')
    expect(separator).toHaveAttribute('aria-valuemin', '30')
    expect(separator).toHaveAttribute('aria-valuemax', '75')
    expect(separator).toHaveAttribute('aria-valuenow', '55')
    expect(separator.parentElement).toHaveStyle({ '--editor-ratio': '55%' })

    fireEvent.keyDown(separator, { key: 'ArrowUp' })
    expect(separator).toHaveAttribute('aria-valuenow', '53')
    expect(separator.parentElement).toHaveStyle({ '--editor-ratio': '53%' })

    fireEvent.keyDown(separator, { key: 'ArrowDown' })
    expect(separator).toHaveAttribute('aria-valuenow', '55')
  })

  it('renders three localized vertical separators', () => {
    seedProject()
    render(<App />)

    expect(screen.getByRole('separator', {
      name: 'Resize HTML and JavaScript',
    })).toHaveAttribute('aria-orientation', 'vertical')
    expect(screen.getByRole('separator', {
      name: 'Resize JavaScript and CSS',
    })).toHaveAttribute('aria-orientation', 'vertical')
    expect(screen.getByRole('separator', {
      name: 'Resize preview and output',
    })).toHaveAttribute('aria-orientation', 'vertical')
  })

  it('resizes and resets the preview with keyboard controls', () => {
    seedProject({ previewWidth: 67.3 })
    const view = render(<App />)
    const output = view.container.querySelector('.app-output')
    vi.spyOn(output, 'getBoundingClientRect').mockReturnValue({
      bottom: 900,
      height: 400,
      left: 0,
      right: 1212,
      top: 500,
      width: 1212,
      x: 0,
      y: 500,
      toJSON: () => ({}),
    })
    const separator = screen.getByRole('separator', {
      name: 'Resize preview and output',
    })

    fireEvent.keyDown(separator, { key: 'ArrowRight' })
    expect(separator).toHaveAttribute('aria-valuenow', '68.3')

    fireEvent.keyDown(separator, { key: 'ArrowLeft', shiftKey: true })
    expect(separator).toHaveAttribute('aria-valuenow', '63.3')

    fireEvent.doubleClick(separator)
    expect(separator).toHaveAttribute('aria-valuenow', '67.3')
  })

  it('drags and persists the preview width without changing height', () => {
    seedProject({ splitRatio: 55, previewWidth: 67.3 })
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const view = render(<App />)
    const output = view.container.querySelector('.app-output')
    const separator = screen.getByRole('separator', {
      name: 'Resize preview and output',
    })
    vi.spyOn(output, 'getBoundingClientRect').mockReturnValue({
      bottom: 900,
      height: 400,
      left: 0,
      right: 1212,
      top: 500,
      width: 1212,
      x: 0,
      y: 500,
      toJSON: () => ({}),
    })
    separator.setPointerCapture = vi.fn()
    separator.hasPointerCapture = vi.fn(() => false)

    dispatchPointerEvent(separator, 'pointerdown', {
      pointerId: 12,
      clientX: 800,
    })
    dispatchPointerEvent(separator, 'pointermove', {
      pointerId: 12,
      clientX: 860,
    })
    dispatchPointerEvent(separator, 'pointerup', {
      pointerId: 12,
      clientX: 860,
    })

    expect(separator).toHaveAttribute('aria-valuenow', '72.3')
    expect(screen.getByRole('separator', {
      name: 'Resize editors',
    })).toHaveAttribute('aria-valuenow', '55')

    act(() => vi.advanceTimersByTime(300))
    const saved = JSON.parse(setItem.mock.calls.at(-1)[1])
    expect(saved).toMatchObject({
      splitRatio: 55,
      previewWidth: 72.3,
      editorWidths: [33.3, 33.3, 33.4],
    })
  })

  it('keeps width state unchanged while resizing editor height', () => {
    seedProject({ splitRatio: 55, previewWidth: 67.3 })
    render(<App />)
    const horizontal = screen.getByRole('separator', {
      name: 'Resize editors',
    })
    const vertical = screen.getByRole('separator', {
      name: 'Resize preview and output',
    })

    fireEvent.keyDown(horizontal, { key: 'ArrowDown' })

    expect(horizontal).toHaveAttribute('aria-valuenow', '57')
    expect(vertical).toHaveAttribute('aria-valuenow', '67.3')
  })

  it.each([30, 55, 75])(
    'applies a persisted split ratio of %s to CSS and ARIA',
    (splitRatio) => {
      seedProject({ splitRatio })
      render(<App />)
      const separator = screen.getByRole('separator', { name: 'Resize editors' })

      expect(separator).toHaveAttribute('aria-valuenow', String(splitRatio))
      expect(separator.parentElement).toHaveStyle({
        '--editor-ratio': `${splitRatio}%`,
      })
    },
  )

  it('normalizes a corrupted persisted split ratio before CSS and ARIA', () => {
    seedProject({ splitRatio: 500 })
    render(<App />)
    const separator = screen.getByRole('separator', { name: 'Resize editors' })

    expect(separator).toHaveAttribute('aria-valuenow', '75')
    expect(separator.parentElement).toHaveStyle({ '--editor-ratio': '75%' })
  })

  it('preserves the grab offset and uses the workspace content box while dragging', () => {
    seedProject({ splitRatio: 55 })
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    render(<App />)
    const separator = screen.getByRole('separator', { name: 'Resize editors' })
    const workspace = separator.parentElement
    workspace.style.paddingTop = '20px'
    workspace.style.paddingBottom = '20px'
    vi.spyOn(workspace, 'getBoundingClientRect').mockReturnValue({
      bottom: 900,
      height: 800,
      left: 0,
      right: 1200,
      top: 100,
      width: 1200,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    })
    vi.spyOn(separator, 'getBoundingClientRect').mockReturnValue({
      bottom: 550,
      height: 12,
      left: 0,
      right: 1200,
      top: 538,
      width: 1200,
      x: 0,
      y: 538,
      toJSON: () => ({}),
    })
    separator.setPointerCapture = vi.fn()
    separator.hasPointerCapture = vi.fn(() => true)
    separator.releasePointerCapture = vi.fn()

    dispatchPointerEvent(separator, 'pointerdown', {
      pointerId: 7,
      button: 0,
      clientY: 544,
    })
    dispatchPointerEvent(separator, 'pointermove', {
      pointerId: 7,
      clientY: 544,
    })
    expect(separator).toHaveAttribute('aria-valuenow', '55')

    dispatchPointerEvent(separator, 'pointermove', {
      pointerId: 7,
      clientY: 696,
    })
    dispatchPointerEvent(separator, 'pointerup', {
      pointerId: 7,
      clientY: 696,
    })

    expect(separator).toHaveAttribute('aria-valuenow', '75')
    expect(workspace).toHaveStyle({ '--editor-ratio': '75%' })
    expect(separator.releasePointerCapture).toHaveBeenCalledWith(7)

    act(() => vi.advanceTimersByTime(300))
    const saved = JSON.parse(setItem.mock.calls.at(-1)[1])
    expect(saved.splitRatio).toBe(75)
  })

  it('clears stale drag state when pointer capture is lost', () => {
    seedProject({ splitRatio: 55 })
    render(<App />)
    const separator = screen.getByRole('separator', { name: 'Resize editors' })
    const workspace = separator.parentElement
    workspace.style.paddingTop = '20px'
    workspace.style.paddingBottom = '20px'
    vi.spyOn(workspace, 'getBoundingClientRect').mockReturnValue({
      bottom: 900,
      height: 800,
      left: 0,
      right: 1200,
      top: 100,
      width: 1200,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    })
    vi.spyOn(separator, 'getBoundingClientRect').mockReturnValue({
      bottom: 550,
      height: 12,
      left: 0,
      right: 1200,
      top: 538,
      width: 1200,
      x: 0,
      y: 538,
      toJSON: () => ({}),
    })
    separator.setPointerCapture = vi.fn()
    separator.hasPointerCapture = vi.fn(() => false)
    separator.releasePointerCapture = vi.fn()

    dispatchPointerEvent(separator, 'pointerdown', {
      pointerId: 9,
      button: 0,
      clientY: 544,
    })
    dispatchPointerEvent(separator, 'lostpointercapture', {
      pointerId: 9,
      clientY: 544,
    })
    dispatchPointerEvent(separator, 'pointermove', {
      pointerId: 9,
      clientY: 696,
    })
    dispatchPointerEvent(separator, 'pointerup', {
      pointerId: 9,
      clientY: 696,
    })

    expect(separator).toHaveAttribute('aria-valuenow', '55')
    expect(separator.releasePointerCapture).not.toHaveBeenCalled()
  })

  it('keeps pointer release safe when capture ownership changes', () => {
    seedProject({ splitRatio: 55 })
    render(<App />)
    const separator = screen.getByRole('separator', { name: 'Resize editors' })
    separator.setPointerCapture = vi.fn()
    separator.hasPointerCapture = vi.fn(() => true)
    separator.releasePointerCapture = vi.fn(() => {
      throw new DOMException('Pointer capture was already released')
    })
    vi.spyOn(separator, 'getBoundingClientRect').mockReturnValue({
      bottom: 550,
      height: 12,
      left: 0,
      right: 1200,
      top: 538,
      width: 1200,
      x: 0,
      y: 538,
      toJSON: () => ({}),
    })

    dispatchPointerEvent(separator, 'pointerdown', {
      pointerId: 11,
      button: 0,
      clientY: 544,
    })

    expect(() => {
      dispatchPointerEvent(separator, 'pointerup', {
        pointerId: 11,
        clientY: 544,
      })
    }).not.toThrow()
  })

  it('clears runtime output on a new run and rejects stale run events', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ javascript: '2 + 3' })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Run' }))
    const firstFrame = screen.getByTitle('Preview')
    const firstRun = acceptRun(firstFrame)
    emitRunEvent(firstFrame, firstRun, {
      type: 'console',
      level: 'log',
      args: ['old log'],
    })
    emitRunEvent(firstFrame, firstRun, {
      type: 'runtime-error',
      name: 'Error',
      message: 'old failure',
      line: 1,
      column: 1,
      stack: null,
    })
    emitRunEvent(firstFrame, firstRun, { type: 'result', value: 5 })

    await user.click(screen.getByRole('button', { name: 'Run' }))
    const secondFrame = screen.getByTitle('Preview')
    expect(secondFrame).not.toBe(firstFrame)
    acceptRun(secondFrame)

    dispatchPreviewMessage(firstFrame, {
      channel: 'playground',
      type: 'console',
      runId: firstRun.runId,
      token: firstRun.token,
      level: 'log',
      args: ['stale log'],
    })

    expect(screen.getByRole('tabpanel', { name: 'Console' }))
      .toHaveTextContent('No messages yet')
    await user.click(screen.getByRole('tab', { name: 'Errors' }))
    expect(screen.getByRole('tabpanel', { name: 'Errors' }))
      .toHaveTextContent('No errors yet')
    await user.click(screen.getByRole('tab', { name: 'Result' }))
    expect(screen.getByRole('tabpanel', { name: 'Result' }))
      .toHaveTextContent('No result yet')
  })

  it('invalidates a timed-out run, preserves its diagnostic, and clears its iframe', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({
      javascript: `
        setTimeout(() => console.log('late callback'), 2100)
        while (true) {}
      `,
    })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Run' }))
    const timedOutFrame = screen.getByTitle('Preview')
    const timedOutRun = acceptRun(timedOutFrame)
    emitRunEvent(timedOutFrame, timedOutRun, {
      type: 'runtime-error',
      source: 'javascript',
      severity: 'error',
      name: 'TimeoutError',
      code: 'runtime.timeout',
      message: 'Execution timed out',
      stack: null,
      line: null,
      column: null,
    })

    const clearedFrame = screen.getByTitle('Preview')
    expect(clearedFrame).not.toBe(timedOutFrame)
    const clearedPostMessage = vi.spyOn(
      clearedFrame.contentWindow,
      'postMessage',
    )
    dispatchPreviewMessage(clearedFrame, {
      channel: 'playground',
      type: 'ready',
    })
    expect(clearedPostMessage).not.toHaveBeenCalled()

    emitRunEvent(timedOutFrame, timedOutRun, {
      type: 'console',
      level: 'log',
      args: ['late callback'],
    })
    emitRunEvent(timedOutFrame, timedOutRun, {
      type: 'result',
      value: 'late output',
    })

    expect(screen.getByRole('tabpanel', { name: 'Console' }))
      .toHaveTextContent('No messages yet')
    await user.click(screen.getByRole('tab', { name: /Errors/ }))
    expect(screen.getByText(t('en', 'diagnostic.timeout')))
      .toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Result' }))
    expect(screen.getByRole('tabpanel', { name: 'Result' }))
      .toHaveTextContent('No result yet')
  })

  it('does not let a stale timeout invalidate the newer active run', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ javascript: '2 + 3' })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Run' }))
    const firstFrame = screen.getByTitle('Preview')
    const firstRun = acceptRun(firstFrame)

    await user.click(screen.getByRole('button', { name: 'Run' }))
    const secondFrame = screen.getByTitle('Preview')
    const secondRun = acceptRun(secondFrame)

    emitRunEvent(firstFrame, firstRun, {
      type: 'runtime-error',
      source: 'javascript',
      severity: 'error',
      name: 'TimeoutError',
      code: 'runtime.timeout',
      message: 'Execution timed out',
      stack: null,
      line: null,
      column: null,
    })
    emitRunEvent(secondFrame, secondRun, {
      type: 'result',
      value: 5,
    })

    expect(screen.getByTitle('Preview')).toBe(secondFrame)
    await user.click(screen.getByRole('tab', { name: 'Result' }))
    expect(screen.getByRole('tabpanel', { name: 'Result' }))
      .toHaveTextContent('5')
  })

  it('does not create a run when JavaScript parsing fails', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ javascript: 'const =' })
    render(<App />)
    const emptyFrame = screen.getByTitle('Preview')

    await user.click(screen.getByRole('button', { name: 'Run' }))

    expect(screen.getByTitle('Preview')).toBe(emptyFrame)
    await user.click(screen.getByRole('tab', { name: /Errors/ }))
    expect(screen.getByRole('tabpanel', { name: /Errors/ }))
      .not.toHaveTextContent('No errors yet')
  })

  it('preserves active runtime diagnostics and output after a parse failure', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ javascript: 'console.log("ready")\n5' })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Run' }))
    const successfulFrame = screen.getByTitle('Preview')
    const successfulRun = acceptRun(successfulFrame)
    emitRunEvent(successfulFrame, successfulRun, {
      type: 'console',
      level: 'log',
      args: ['successful output'],
    })
    emitRunEvent(successfulFrame, successfulRun, {
      type: 'result',
      value: 5,
    })
    for (let occurrence = 0; occurrence < 2; occurrence += 1) {
      emitRunEvent(successfulFrame, successfulRun, {
        type: 'unhandled-rejection',
        source: 'javascript',
        severity: 'error',
        name: 'Error',
        message: 'async failure',
        line: null,
        column: null,
        stack: 'Error: async failure',
      })
    }

    replaceEditor('javascript', 'const =')
    await user.click(screen.getByRole('button', { name: 'Run' }))

    expect(screen.getByTitle('Preview')).toBe(successfulFrame)
    expect(screen.getByRole('tabpanel', { name: 'Console' }))
      .toHaveTextContent('successful output')
    await user.click(screen.getByRole('tab', { name: 'Result' }))
    expect(screen.getByRole('tabpanel', { name: 'Result' })).toHaveTextContent('5')

    emitRunEvent(successfulFrame, successfulRun, {
      type: 'console',
      level: 'log',
      args: ['still active'],
    })
    await user.click(screen.getByRole('tab', { name: 'Console' }))
    expect(screen.getByRole('tabpanel', { name: 'Console' }))
      .toHaveTextContent('still active')
    await user.click(screen.getByRole('tab', { name: /Errors/ }))
    const failedPreparationErrors = screen.getByRole('tabpanel', { name: /Errors/ })
    const retainedRuntime = within(failedPreparationErrors)
      .getAllByRole('button', { name: /async failure/ })
    expect(retainedRuntime).toHaveLength(1)
    expect(retainedRuntime[0]).toHaveTextContent('×2')
    expect(failedPreparationErrors).toHaveTextContent('Unexpected token')

    replaceEditor('javascript', '6')
    await user.click(screen.getByRole('button', { name: 'Run' }))
    const recoveredFrame = screen.getByTitle('Preview')
    expect(recoveredFrame).not.toBe(successfulFrame)
    acceptRun(recoveredFrame)

    expect(screen.queryByText('Error: async failure')).not.toBeInTheDocument()
    expect(screen.getByRole('tabpanel', { name: 'Errors' }))
      .toHaveTextContent('No errors yet')
  })

  it.each([
    ['window error', 'runtime-error'],
    ['unhandled rejection', 'unhandled-rejection'],
  ])('maps an asynchronous %s to user source and focuses it', async (
    _label,
    eventType,
  ) => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const source = 'let i = 0; while (i++ < 1) { user() }'
    seedProject({ javascript: source })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Run' }))
    const frame = screen.getByTitle('Preview')
    const run = acceptRun(frame)
    const generatedColumn = run.javascript.indexOf('user') + 1
    emitRunEvent(frame, run, {
      type: eventType,
      source: 'javascript',
      severity: 'error',
      name: 'ReferenceError',
      message: 'user is not defined',
      line: 1,
      column: generatedColumn,
      stack: 'ReferenceError: user is not defined',
    })

    await user.click(screen.getByRole('tab', { name: /Errors/ }))
    await user.click(screen.getByRole('button', {
      name: /ReferenceError: user is not defined/,
    }))

    const view = editorView('javascript')
    expect(view.state.selection.main.from).toBe(source.indexOf('user'))
    expect(view.state.selection.main.to).toBe(source.indexOf('user') + 1)
    expect(screen.getByLabelText('JAVASCRIPT code editor')).toHaveFocus()
    await waitFor(() => {
      expect(document.querySelector('.cm-lint-marker')).toBeInTheDocument()
    })
  })

  it('preserves real-protocol error names and reveals only positioned errors', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ javascript: 'const value = 1\nvalue' })
    render(<App />)
    const javascriptView = editorView('javascript')
    act(() => {
      javascriptView.dispatch({ selection: { anchor: 3 } })
    })

    await user.click(screen.getByRole('button', { name: 'Run' }))
    const frame = screen.getByTitle('Preview')
    const run = acceptRun(frame)
    emitRunEvent(frame, run, {
      type: 'runtime-error',
      source: 'javascript',
      severity: 'error',
      name: 'ReferenceError',
      message: 'boom',
      line: 2,
      column: 1,
      stack: null,
    })
    emitRunEvent(frame, run, {
      type: 'runtime-error',
      source: 'javascript',
      severity: 'error',
      name: 'TypeError',
      message: 'boom',
      line: 2,
      column: 1,
      stack: null,
    })
    emitRunEvent(frame, run, {
      type: 'unhandled-rejection',
      source: 'javascript',
      severity: 'error',
      name: 'RangeError',
      message: 'RangeError: unpositioned',
      line: null,
      column: null,
      stack: null,
    })

    await user.click(screen.getByRole('tab', { name: /Errors/ }))
    expect(screen.getByText('ReferenceError: boom')).toBeInTheDocument()
    expect(screen.getByText('TypeError: boom')).toBeInTheDocument()
    expect(screen.getByText('RangeError: unpositioned')).toBeInTheDocument()
    expect(screen.queryByText('RangeError: RangeError: unpositioned'))
      .not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /RangeError: unpositioned/ }))
    expect(editorView('javascript').state.selection.main.from).toBe(3)
  })

  it('formats the current editor and all editors while preserving invalid source on failure', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    seedProject({
      html: '<main><span>x</span></main>',
      css: 'body{color:red}',
      javascript: 'const x={a:1}',
    })
    render(<App />)

    await user.click(within(screen.getByRole('tabpanel', { name: 'HTML' }))
      .getByRole('button', { name: 'Format' }))
    await waitFor(() => {
      expect(editorView('html').state.doc.toString()).toContain('\n')
    })

    await user.click(screen.getByRole('button', { name: 'Format all' }))
    await waitFor(() => {
      expect(editorView('css').state.doc.toString()).toBe('body {\n  color: red;\n}\n')
      expect(editorView('javascript').state.doc.toString())
        .toBe('const x = { a: 1 }\n')
    })

    const invalid = 'const ='
    replaceEditor('javascript', invalid)
    await user.click(within(screen.getByRole('tabpanel', { name: 'JavaScript' }))
      .getByRole('button', { name: 'Format' }))
    await waitFor(() => {
      expect(screen.getByText(t('en', 'notice.formatFailed'))).toBeInTheDocument()
    })
    expect(editorView('javascript').state.doc.toString()).toBe(invalid)
  })

  it('formats only the blurred editor when auto-format is enabled', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    const originalHtml = '<main><span>Keep me</span></main>'
    seedProject({
      autoFormat: true,
      html: originalHtml,
    })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('checkbox', { name: 'Auto-format' })).toBeChecked()
    replaceEditor('javascript', 'const x={a:1}')
    const javascriptEditor = screen.getByLabelText('JAVASCRIPT code editor')
    javascriptEditor.focus()
    await user.click(screen.getByRole('button', { name: 'Run' }))

    await waitFor(() => {
      expect(editorView('javascript').state.doc.toString())
        .toBe('const x = { a: 1 }\n')
    })
    expect(editorView('html').state.doc.toString()).toBe(originalHtml)
  })

  it('leaves the blurred editor unchanged when auto-format is disabled', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    const source = 'const x={a:1}'
    const formatSource = vi.spyOn(FormatSourceModule, 'formatSource')
    seedProject({ autoFormat: false })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('checkbox', { name: 'Auto-format' }))
      .not.toBeChecked()
    replaceEditor('javascript', source)
    const javascriptEditor = screen.getByLabelText('JAVASCRIPT code editor')
    javascriptEditor.focus()
    await user.click(screen.getByRole('button', { name: 'Run' }))

    expect(editorView('javascript').state.doc.toString()).toBe(source)
    expect(formatSource).not.toHaveBeenCalled()
  })

  it('keeps automatic formatting failures silent', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    const pending = deferred()
    const invalid = 'const ='
    const formatSource = vi.spyOn(FormatSourceModule, 'formatSource')
      .mockImplementationOnce(() => pending.promise)
    seedProject({ autoFormat: true })
    render(<App />)

    replaceEditor('javascript', invalid)
    const javascriptEditor = screen.getByLabelText('JAVASCRIPT code editor')
    javascriptEditor.focus()
    await user.click(screen.getByRole('button', { name: 'Run' }))

    expect(formatSource).toHaveBeenCalledWith('javascript', invalid)
    await act(async () => {
      pending.reject(new Error('invalid source'))
      await pending.promise.catch(() => {})
    })
    expect(editorView('javascript').state.doc.toString()).toBe(invalid)
    expect(screen.queryByText(t('en', 'notice.formatFailed')))
      .not.toBeInTheDocument()
  })

  it('does not apply stale automatic formatting after a code edit', async () => {
    vi.useRealTimers()
    const pending = deferred()
    const formatSource = vi.spyOn(FormatSourceModule, 'formatSource')
      .mockImplementationOnce(() => pending.promise)
    seedProject({ autoFormat: true, javascript: 'const x={a:1}' })
    render(<App />)

    fireEvent.blur(screen.getByLabelText('JAVASCRIPT code editor'))
    expect(formatSource).toHaveBeenCalledWith('javascript', 'const x={a:1}')
    replaceEditor('javascript', 'const latest = true')
    await act(async () => {
      pending.resolve('const x = { a: 1 }\n')
      await pending.promise
    })

    expect(editorView('javascript').state.doc.toString())
      .toBe('const latest = true')
  })

  it('does not let a stale formatting failure replace a newer success', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    const first = deferred()
    const second = deferred()
    vi.spyOn(FormatSourceModule, 'formatSource')
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise)
    seedProject({ html: '<main>first</main>' })
    render(<App />)
    const formatButton = within(screen.getByRole('tabpanel', { name: 'HTML' }))
      .getByRole('button', { name: 'Format' })

    await user.click(formatButton)
    replaceEditor('html', '<main>second</main>')
    await user.click(formatButton)
    await act(async () => {
      second.resolve('<main>second formatted</main>\n')
      await second.promise
    })
    await act(async () => {
      first.reject(new Error('stale failure'))
      await first.promise.catch(() => {})
    })

    expect(editorView('html').state.doc.toString())
      .toBe('<main>second formatted</main>\n')
    expect(screen.queryByText(t('en', 'notice.formatFailed')))
      .not.toBeInTheDocument()
  })

  it('does not let a stale formatting success clear a newer failure', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    const first = deferred()
    const second = deferred()
    vi.spyOn(FormatSourceModule, 'formatSource')
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise)
    seedProject({ html: '<main>first</main>' })
    render(<App />)
    const formatButton = within(screen.getByRole('tabpanel', { name: 'HTML' }))
      .getByRole('button', { name: 'Format' })

    await user.click(formatButton)
    replaceEditor('html', '<main>second</main>')
    await user.click(formatButton)
    await act(async () => {
      second.reject(new Error('new failure'))
      await second.promise.catch(() => {})
    })
    await act(async () => {
      first.resolve('<main>stale formatted</main>\n')
      await first.promise
    })

    expect(editorView('html').state.doc.toString()).toBe('<main>second</main>')
    expect(screen.getByText(t('en', 'notice.formatFailed'))).toBeInTheDocument()
  })

  it('invalidates a pending formatting failure after a code edit', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    const pending = deferred()
    vi.spyOn(FormatSourceModule, 'formatSource')
      .mockImplementationOnce(() => pending.promise)
    seedProject({ html: '<main>first</main>' })
    render(<App />)
    const formatButton = within(screen.getByRole('tabpanel', { name: 'HTML' }))
      .getByRole('button', { name: 'Format' })

    await user.click(formatButton)
    replaceEditor('html', '<main>edited</main>')
    await act(async () => {
      pending.reject(new Error('stale failure'))
      await pending.promise.catch(() => {})
    })

    expect(editorView('html').state.doc.toString()).toBe('<main>edited</main>')
    expect(screen.queryByText(t('en', 'notice.formatFailed')))
      .not.toBeInTheDocument()
  })

  it('invalidates a pending formatting success after reset', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    const pending = deferred()
    const defaultHtml = createDefaultProject('en').html
    vi.spyOn(FormatSourceModule, 'formatSource')
      .mockImplementationOnce(() => pending.promise)
    seedProject({ html: defaultHtml })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    const formatButton = within(screen.getByRole('tabpanel', { name: 'HTML' }))
      .getByRole('button', { name: 'Format' })

    await user.click(formatButton)
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await act(async () => {
      pending.resolve('<main>stale formatted source</main>\n')
      await pending.promise
    })

    expect(editorView('html').state.doc.toString()).toBe(defaultHtml)
    expect(screen.queryByText(t('en', 'notice.formatFailed')))
      .not.toBeInTheDocument()
  })

  it('resets localized defaults while preserving the selected language', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ language: 'ru', html: '<main>Custom</main>' })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.settings') }))
    await user.selectOptions(
      screen.getByLabelText(t('ru', 'toolbar.language')),
      'en',
    )
    await user.click(screen.getByRole('button', { name: 'Reset' }))

    await user.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByLabelText('Language')).toHaveValue('en')
    expect(editorView('html').state.doc.toString()).toContain('Hello, Playground!')
    expect(window.confirm).toHaveBeenCalledWith(t('en', 'confirm.reset'))
  })

  it('persists the selected theme independently from project reset', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ language: 'ru' })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Настройки' }))
    await user.selectOptions(screen.getByLabelText('Тема'), 'light')

    expect(document.documentElement.dataset.theme).toBe('light')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')

    await user.click(screen.getByRole('button', { name: 'Сбросить' }))
    await user.click(screen.getByRole('button', { name: 'Настройки' }))

    expect(screen.getByLabelText('Тема')).toHaveValue('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('downloads the current workspace from Settings', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ workspaceMode: 'web' })
    const createObjectURL = vi.fn(() => 'blob:project-export')
    const revokeObjectURL = vi.fn()
    Object.defineProperties(URL, {
      createObjectURL: { configurable: true, value: createObjectURL },
      revokeObjectURL: { configurable: true, value: revokeObjectURL },
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Settings' }))
    await user.click(screen.getByRole('button', { name: 'Download project' }))

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:project-export')
    expect(document.querySelector('a[download]')).toBeNull()
  })

  it('shows a localized notice when project download fails', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ language: 'ru' })
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => {
        throw new Error('Download unavailable')
      }),
    })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Настройки' }))
    await user.click(screen.getByRole('button', { name: 'Скачать проект' }))

    expect(screen.getByRole('status')).toHaveTextContent(
      t('ru', 'notice.exportFailed'),
    )
  })

  it('confirms and imports a Web ZIP while preserving interface settings', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const current = seedProject({
      language: 'ru',
      autoRun: false,
      autoFormat: true,
      html: '<main>Старый проект</main>',
    })
    const files = buildProjectExportFiles({
      ...current,
      html: '<main>Импортирован</main>',
      css: 'main { color: tomato; }',
      javascript: "console.log('imported')",
    }, 'web')
    const bytes = createProjectArchive(files)
    const file = new File([bytes], 'playground-web.zip', {
      type: 'application/zip',
    })
    Object.defineProperty(file, 'arrayBuffer', {
      value: vi.fn(async () => bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      )),
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Настройки' }))
    await user.upload(document.querySelector('input[type="file"]'), file)

    await waitFor(() => {
      expect(window.confirm).toHaveBeenCalledWith(t('ru', 'confirm.importProject', {
        mode: t('ru', 'mode.web'),
        count: 3,
      }))
      expect(editorView('html').state.doc.toString())
        .toBe('<main>Импортирован</main>')
    })
    expect(screen.getByRole('status')).toHaveTextContent(
      t('ru', 'notice.imported'),
    )
    await user.click(screen.getByRole('button', { name: 'Настройки' }))
    expect(screen.getByLabelText('Автозапуск')).not.toBeChecked()
    expect(screen.getByLabelText('Автоформатирование')).toBeChecked()
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY))).toEqual(
      expect.objectContaining({
        html: '<main>Импортирован</main>',
        autoRun: false,
        autoFormat: true,
      }),
    )
  })

  it('keeps the current project when an imported ZIP is invalid', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ language: 'ru', html: '<main>Оставить</main>' })
    const file = new File(['not a zip'], 'broken.zip', {
      type: 'application/zip',
    })
    Object.defineProperty(file, 'arrayBuffer', {
      value: vi.fn(async () => new Uint8Array([1, 2, 3]).buffer),
    })
    vi.spyOn(window, 'confirm')
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Настройки' }))
    await user.upload(document.querySelector('input[type="file"]'), file)

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        t('ru', 'notice.import.invalidArchive'),
      )
    })
    expect(window.confirm).not.toHaveBeenCalled()
    expect(editorView('html').state.doc.toString()).toBe('<main>Оставить</main>')
  })

  it('does not replace the current project when ZIP import is cancelled', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const current = seedProject({
      language: 'ru',
      javascript: "console.log('оставить')",
    })
    const files = buildProjectExportFiles({
      ...current,
      javascript: "console.log('заменить')",
    }, 'javascript')
    const bytes = createProjectArchive(files)
    const file = new File([bytes], 'playground-js.zip', {
      type: 'application/zip',
    })
    Object.defineProperty(file, 'arrayBuffer', {
      value: vi.fn(async () => bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      )),
    })
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<App />)

    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.settings') }))
    await user.upload(document.querySelector('input[type="file"]'), file)

    await waitFor(() => expect(window.confirm).toHaveBeenCalledOnce())
    expect(editorView('javascript').state.doc.toString())
      .toBe("console.log('оставить')")
    expect(screen.queryByText(t('ru', 'notice.imported'))).not.toBeInTheDocument()
  })

  it('preserves edits made while an imported archive is still being read', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const current = seedProject({
      language: 'ru',
      html: '<main>До чтения</main>',
    })
    const bytes = createProjectArchive(buildProjectExportFiles({
      ...current,
      javascript: "console.log('импорт')",
    }, 'javascript'))
    let finishReading
    const reading = new Promise((resolve) => {
      finishReading = () => resolve(bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ))
    })
    const file = new File([bytes], 'slow-project.zip', {
      type: 'application/zip',
    })
    Object.defineProperty(file, 'arrayBuffer', {
      value: vi.fn(() => reading),
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.settings') }))
    await user.upload(document.querySelector('input[type="file"]'), file)
    replaceEditor('html', '<main>Во время чтения</main>')
    finishReading()

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(t('ru', 'notice.imported'))
    })
    await user.click(screen.getByRole('radio', { name: t('ru', 'mode.web') }))
    expect(editorView('html').state.doc.toString())
      .toBe('<main>Во время чтения</main>')
  })

  it('uses the localized fullscreen close label', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    seedProject({ language: 'ru' })
    render(<App />)

    await user.click(screen.getByRole('button', {
      name: t('ru', 'preview.openSeparate'),
    }))

    expect(screen.getByRole('dialog', {
      name: t('ru', 'preview.openSeparate'),
    })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Закрыть' })).toBeInTheDocument()
  })

  it('uses localized accessible labels for editor and output groups', () => {
    seedProject({ language: 'ru' })
    render(<App />)

    expect(screen.getByRole('tablist', { name: 'Редакторы' }))
      .toBeInTheDocument()
    expect(screen.getByRole('tablist', { name: 'Вывод' }))
      .toBeInTheDocument()
    expect(screen.getByLabelText('Ошибки в CSS')).toHaveTextContent('0')
  })

  it.each(['button', 'shortcut'])(
    'cancels pending autorun after a manual %s run',
    async (trigger) => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      seedProject({ autoRun: true })
      render(<App />)
      replaceEditor('html', '<main>Changed</main>')
      act(() => vi.advanceTimersByTime(200))

      if (trigger === 'button') {
        await user.click(screen.getByRole('button', { name: 'Run' }))
      } else {
        fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
      }
      const manualFrame = screen.getByTitle('Preview')
      const run = acceptRun(manualFrame)
      emitRunEvent(manualFrame, run, {
        type: 'console',
        level: 'log',
        args: ['manual output'],
      })

      act(() => vi.advanceTimersByTime(1000))

      expect(screen.getByTitle('Preview')).toBe(manualFrame)
      expect(screen.getByRole('tabpanel', { name: 'Console' }))
        .toHaveTextContent('manual output')
    },
  )

  it.each([
    ['Ctrl+Enter', { ctrlKey: true }],
    ['Meta+Enter', { metaKey: true }],
  ])('cancels %s in CodeMirror and runs exactly once', (_label, modifier) => {
    seedProject()
    const randomUUID = vi.spyOn(window.crypto, 'randomUUID')
    render(<App />)
    const emptyFrame = screen.getByTitle('Preview')
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      ...modifier,
      bubbles: true,
      cancelable: true,
    })

    act(() => {
      screen.getByLabelText('JAVASCRIPT code editor').dispatchEvent(event)
    })

    expect(event.defaultPrevented).toBe(true)
    expect(randomUUID).toHaveBeenCalledOnce()
    expect(screen.getByTitle('Preview')).not.toBe(emptyFrame)
  })

  it('removes the global shortcut listener on unmount', () => {
    seedProject()
    const view = render(<App />)
    const removeEventListener = vi.spyOn(window, 'removeEventListener')
    view.unmount()
    expect(removeEventListener).toHaveBeenCalledWith('keydown', expect.any(Function))
  })
})
