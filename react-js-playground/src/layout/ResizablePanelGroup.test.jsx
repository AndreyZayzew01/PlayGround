import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ResizablePanelGroup } from './ResizablePanelGroup.jsx'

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
