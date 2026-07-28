import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { VerticalResizeHandle } from './VerticalResizeHandle.jsx'

function createProps(overrides = {}) {
  return {
    label: 'Resize HTML and CSS',
    value: 33.3,
    minimum: 20,
    maximum: 46.6,
    onResizeStart: vi.fn(),
    onResize: vi.fn(),
    onResizeEnd: vi.fn(),
    onStep: vi.fn(),
    onReset: vi.fn(),
    ...overrides,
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

describe('VerticalResizeHandle', () => {
  it('exposes vertical separator semantics and keyboard steps', () => {
    const onStep = vi.fn()
    const props = createProps({ onStep })
    render(<VerticalResizeHandle {...props} />)
    const handle = screen.getByRole('separator', { name: props.label })

    expect(handle).toHaveAttribute('aria-orientation', 'vertical')
    expect(handle).toHaveAttribute('aria-valuenow', '33.3')
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true })
    expect(onStep).toHaveBeenNthCalledWith(1, -1)
    expect(onStep).toHaveBeenNthCalledWith(2, 5)
  })

  it('reports cumulative pointer movement and safe completion', () => {
    const onResize = vi.fn()
    const onResizeEnd = vi.fn()
    const props = createProps({ onResize, onResizeEnd })
    render(
      <VerticalResizeHandle
        {...props}
      />,
    )
    const handle = screen.getByRole('separator')
    handle.setPointerCapture = vi.fn()
    handle.hasPointerCapture = vi.fn(() => true)
    handle.releasePointerCapture = vi.fn()

    dispatchPointerEvent(handle, 'pointerdown', {
      pointerId: 7,
      clientX: 400,
    })
    dispatchPointerEvent(handle, 'pointermove', {
      pointerId: 7,
      clientX: 460,
    })
    dispatchPointerEvent(handle, 'pointerup', {
      pointerId: 7,
      clientX: 460,
    })

    expect(onResize).toHaveBeenCalledWith(60)
    expect(onResizeEnd).toHaveBeenCalledOnce()
    expect(handle.releasePointerCapture).toHaveBeenCalledWith(7)
  })

  it('ignores right-button pointerdown', () => {
    const onResizeStart = vi.fn()
    const props = createProps({ onResizeStart })
    render(<VerticalResizeHandle {...props} />)
    const handle = screen.getByRole('separator')

    dispatchPointerEvent(handle, 'pointerdown', {
      button: 2,
      pointerId: 9,
      clientX: 400,
    })

    expect(handle).not.toHaveClass('vertical-resize-handle--dragging')
    expect(onResizeStart).not.toHaveBeenCalled()
  })

  it('keeps visual dragging state until every pointer completion event', () => {
    const onResizeEnd = vi.fn()
    const props = createProps({ onResizeEnd })
    render(<VerticalResizeHandle {...props} />)
    const handle = screen.getByRole('separator')
    handle.setPointerCapture = vi.fn()
    const completionEvents = [
      'pointerup',
      'pointercancel',
      'lostpointercapture',
    ]

    completionEvents.forEach((completionEvent, index) => {
      const pointerId = index + 10
      onResizeEnd.mockClear()
      dispatchPointerEvent(handle, 'pointerdown', {
        pointerId,
        clientX: 400,
      })
      expect(handle).toHaveClass('vertical-resize-handle--dragging')

      fireEvent.pointerLeave(handle)
      expect(handle).toHaveClass('vertical-resize-handle--dragging')

      dispatchPointerEvent(handle, completionEvent, {
        pointerId,
        clientX: 400,
      })
      expect(handle).not.toHaveClass('vertical-resize-handle--dragging')
      expect(onResizeEnd).toHaveBeenCalledOnce()

      if (completionEvent !== 'lostpointercapture') {
        dispatchPointerEvent(handle, 'lostpointercapture', {
          pointerId,
          clientX: 400,
        })
        expect(onResizeEnd).toHaveBeenCalledOnce()
      }
    })
  })

  it('resets on double click and clears a lost capture', () => {
    const onResize = vi.fn()
    const onReset = vi.fn()
    const props = createProps({ onResize, onReset })
    render(<VerticalResizeHandle {...props} />)
    const handle = screen.getByRole('separator')
    handle.setPointerCapture = vi.fn()

    fireEvent.doubleClick(handle)
    expect(onReset).toHaveBeenCalled()

    dispatchPointerEvent(handle, 'pointerdown', {
      pointerId: 8,
      clientX: 400,
    })
    dispatchPointerEvent(handle, 'lostpointercapture', {
      pointerId: 8,
      clientX: 400,
    })
    dispatchPointerEvent(handle, 'pointermove', {
      pointerId: 8,
      clientX: 460,
    })
    expect(onResize).not.toHaveBeenCalled()
  })
})
