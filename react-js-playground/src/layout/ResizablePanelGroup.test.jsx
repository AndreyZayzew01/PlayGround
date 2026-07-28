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
})
