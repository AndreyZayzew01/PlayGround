import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ResizablePanelGroup } from './ResizablePanelGroup.jsx'

const MOBILE_MEDIA_QUERY = '(max-width: 899px)'

function createBounds(width) {
  return {
    bottom: 400,
    height: 300,
    left: 0,
    right: width,
    top: 100,
    width,
    x: 0,
    y: 100,
    toJSON: () => ({}),
  }
}

function stubMatchMedia(initialMatches) {
  let matches = initialMatches
  const listeners = new Set()
  const mediaQueryList = {
    media: MOBILE_MEDIA_QUERY,
    get matches() {
      return matches
    },
    onchange: null,
    addEventListener: vi.fn((type, listener) => {
      if (type === 'change') listeners.add(listener)
    }),
    removeEventListener: vi.fn((type, listener) => {
      if (type === 'change') listeners.delete(listener)
    }),
    dispatchEvent: vi.fn(),
  }
  vi.stubGlobal('matchMedia', vi.fn(() => mediaQueryList))

  return {
    mediaQueryList,
    setMatches(nextMatches) {
      matches = nextMatches
      listeners.forEach((listener) => listener({
        matches,
        media: MOBILE_MEDIA_QUERY,
      }))
    },
  }
}

function dispatchPointerEvent(element, type, init) {
  const event = new MouseEvent(type, {
    bubbles: true,
    button: init.button ?? 0,
    clientX: init.clientX,
  })
  Object.defineProperty(event, 'pointerId', { value: init.pointerId })
  fireEvent(element, event)
}

function renderGroup(onChange = vi.fn()) {
  const view = render(
    <ResizablePanelGroup
      className="test-group"
      widths={[33.3, 33.3, 33.4]}
      minimumWidths={[240, 240, 240]}
      defaultWidths={[33.3, 33.3, 33.4]}
      labels={['Resize first pair', 'Resize second pair']}
      onChange={onChange}
    >
      <section>HTML</section>
      <section>CSS</section>
      <section>JavaScript</section>
    </ResizablePanelGroup>,
  )
  const group = view.container.querySelector('.test-group')
  vi.spyOn(group, 'getBoundingClientRect').mockReturnValue({
    bottom: 400,
    height: 300,
    left: 0,
    right: 1224,
    top: 100,
    width: 1224,
    x: 0,
    y: 100,
    toJSON: () => ({}),
  })
  return { ...view, group, onChange }
}

describe('ResizablePanelGroup', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('changes only the pair next to the dragged handle', () => {
    const { onChange } = renderGroup()
    const firstHandle = screen.getAllByRole('separator')[0]
    firstHandle.setPointerCapture = vi.fn()
    firstHandle.hasPointerCapture = vi.fn(() => false)

    dispatchPointerEvent(firstHandle, 'pointerdown', {
      pointerId: 7,
      clientX: 400,
    })
    dispatchPointerEvent(firstHandle, 'pointermove', {
      pointerId: 7,
      clientX: 520,
    })

    expect(onChange).toHaveBeenLastCalledWith([43.3, 23.3, 33.4])
  })

  it('uses a five-point keyboard step and resets the whole row', () => {
    const { onChange } = renderGroup()
    const secondHandle = screen.getAllByRole('separator')[1]

    fireEvent.keyDown(secondHandle, { key: 'ArrowRight', shiftKey: true })
    expect(onChange).toHaveBeenLastCalledWith([33.3, 38.3, 28.4])

    fireEvent.doubleClick(secondHandle)
    expect(onChange).toHaveBeenLastCalledWith([33.3, 33.3, 33.4])
  })

  it('does not resize from the keyboard before the group has a width', () => {
    const { group, onChange } = renderGroup()
    const firstHandle = screen.getAllByRole('separator')[0]
    group.getBoundingClientRect.mockReturnValue({
      bottom: 400,
      height: 300,
      left: 0,
      right: 0,
      top: 100,
      width: 0,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    })

    fireEvent.keyDown(firstHandle, { key: 'ArrowRight' })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('reapplies pixel minimums when the container changes size', () => {
    let resizeCallback
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback) {
        resizeCallback = callback
      }
      observe() {}
      disconnect() {}
    })
    const onChange = vi.fn()
    const view = render(
      <ResizablePanelGroup
        className="test-group"
        widths={[10, 45, 45]}
        minimumWidths={[240, 240, 240]}
        defaultWidths={[33.3, 33.3, 33.4]}
        labels={['Resize first pair', 'Resize second pair']}
        onChange={onChange}
      >
        <section>HTML</section>
        <section>CSS</section>
        <section>JavaScript</section>
      </ResizablePanelGroup>,
    )
    const group = view.container.querySelector('.test-group')
    vi.spyOn(group, 'getBoundingClientRect').mockReturnValue({
      bottom: 400,
      height: 300,
      left: 0,
      right: 984,
      top: 100,
      width: 984,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    })

    resizeCallback()

    expect(onChange).toHaveBeenLastCalledWith([25, 37.5, 37.5])
  })

  it('does not synchronize constraints on mobile mount or observer resize', () => {
    stubMatchMedia(true)
    vi.spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(createBounds(984))
    let resizeCallback
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback) {
        resizeCallback = callback
      }
      observe() {}
      disconnect() {}
    })
    const onChange = vi.fn()

    render(
      <ResizablePanelGroup
        className="test-group"
        widths={[10, 45, 45]}
        minimumWidths={[240, 240, 240]}
        defaultWidths={[33.3, 33.3, 33.4]}
        labels={['Resize first pair', 'Resize second pair']}
        onChange={onChange}
      >
        <section>HTML</section>
        <section>CSS</section>
        <section>JavaScript</section>
      </ResizablePanelGroup>,
    )
    act(() => resizeCallback())

    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not synchronize constraints on mobile window resize fallback', () => {
    stubMatchMedia(true)
    vi.stubGlobal('ResizeObserver', undefined)
    vi.spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(createBounds(984))
    const onChange = vi.fn()

    render(
      <ResizablePanelGroup
        className="test-group"
        widths={[10, 45, 45]}
        minimumWidths={[240, 240, 240]}
        defaultWidths={[33.3, 33.3, 33.4]}
        labels={['Resize first pair', 'Resize second pair']}
        onChange={onChange}
      >
        <section>HTML</section>
        <section>CSS</section>
        <section>JavaScript</section>
      </ResizablePanelGroup>,
    )
    fireEvent(window, new Event('resize'))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('synchronizes constraints immediately after returning to desktop', () => {
    const viewport = stubMatchMedia(true)
    vi.spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(createBounds(984))
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      disconnect() {}
    })
    const onChange = vi.fn()

    render(
      <ResizablePanelGroup
        className="test-group"
        widths={[10, 45, 45]}
        minimumWidths={[240, 240, 240]}
        defaultWidths={[33.3, 33.3, 33.4]}
        labels={['Resize first pair', 'Resize second pair']}
        onChange={onChange}
      >
        <section>HTML</section>
        <section>CSS</section>
        <section>JavaScript</section>
      </ResizablePanelGroup>,
    )
    expect(onChange).not.toHaveBeenCalled()

    act(() => viewport.setMatches(false))

    expect(onChange).toHaveBeenLastCalledWith([25, 37.5, 37.5])
  })

  it('keeps one observer and reads the latest widths and callback after rerender', () => {
    stubMatchMedia(false)
    vi.spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(createBounds(984))
    const resizeCallbacks = []
    const disconnect = vi.fn()
    const ResizeObserverMock = vi.fn(function ResizeObserverStub(callback) {
      resizeCallbacks.push(callback)
      this.observe = vi.fn()
      this.disconnect = disconnect
    })
    vi.stubGlobal('ResizeObserver', ResizeObserverMock)
    const firstOnChange = vi.fn()
    const secondOnChange = vi.fn()
    const minimumWidths = [240, 240, 240]
    const defaultWidths = [33.3, 33.3, 33.4]
    const labels = ['Resize first pair', 'Resize second pair']
    const children = [
      <section key="html">HTML</section>,
      <section key="css">CSS</section>,
      <section key="javascript">JavaScript</section>,
    ]
    const view = render(
      <ResizablePanelGroup
        className="test-group"
        widths={[33.3, 33.3, 33.4]}
        minimumWidths={minimumWidths}
        defaultWidths={defaultWidths}
        labels={labels}
        onChange={firstOnChange}
      >
        {children}
      </ResizablePanelGroup>,
    )

    view.rerender(
      <ResizablePanelGroup
        className="test-group"
        widths={[10, 45, 45]}
        minimumWidths={minimumWidths}
        defaultWidths={defaultWidths}
        labels={labels}
        onChange={secondOnChange}
      >
        {children}
      </ResizablePanelGroup>,
    )
    secondOnChange.mockClear()

    expect(ResizeObserverMock).toHaveBeenCalledOnce()
    expect(disconnect).not.toHaveBeenCalled()

    act(() => resizeCallbacks[0]())

    expect(firstOnChange).not.toHaveBeenCalled()
    expect(secondOnChange).toHaveBeenLastCalledWith([25, 37.5, 37.5])
  })

  it('uses window resize to reapply pixel minimums without ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const onChange = vi.fn()
    const view = render(
      <ResizablePanelGroup
        className="test-group"
        widths={[10, 45, 45]}
        minimumWidths={[240, 240, 240]}
        defaultWidths={[33.3, 33.3, 33.4]}
        labels={['Resize first pair', 'Resize second pair']}
        onChange={onChange}
      >
        <section>HTML</section>
        <section>CSS</section>
        <section>JavaScript</section>
      </ResizablePanelGroup>,
    )
    const group = view.container.querySelector('.test-group')
    let containerWidth = 1224
    vi.spyOn(group, 'getBoundingClientRect').mockImplementation(() => ({
      bottom: 400,
      height: 300,
      left: 0,
      right: containerWidth,
      top: 100,
      width: containerWidth,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    }))

    containerWidth = 984
    fireEvent(window, new Event('resize'))

    expect(onChange).toHaveBeenLastCalledWith([25, 37.5, 37.5])
  })

  it('removes the window resize fallback on unmount', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const addEventListener = vi.spyOn(window, 'addEventListener')
    const removeEventListener = vi.spyOn(window, 'removeEventListener')
    const { unmount } = renderGroup()
    const resizeCall = addEventListener.mock.calls.find(
      ([type]) => type === 'resize',
    )

    expect(resizeCall).toBeDefined()
    const listener = resizeCall[1]

    unmount()

    expect(removeEventListener).toHaveBeenCalledWith('resize', listener)
  })
})
