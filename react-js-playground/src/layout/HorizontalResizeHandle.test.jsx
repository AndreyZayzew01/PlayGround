import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { HorizontalResizeHandle } from './HorizontalResizeHandle.jsx'

function dispatchPointerEvent(element, type, init) {
  const event = new MouseEvent(type, {
    bubbles: true,
    button: init.button ?? 0,
    clientY: init.clientY,
  })
  Object.defineProperty(event, 'pointerId', { value: init.pointerId })
  fireEvent(element, event)
}

describe('HorizontalResizeHandle', () => {
  it('uses horizontal separator semantics, keyboard movement, and reset', () => {
    const onChange = vi.fn()
    const onReset = vi.fn()
    render(
      <HorizontalResizeHandle
        label="Resize React rows"
        value={58}
        minimum={30}
        maximum={75}
        onChange={onChange}
        onReset={onReset}
      />,
    )
    const handle = screen.getByRole('separator', { name: 'Resize React rows' })

    expect(handle).toHaveAttribute('aria-orientation', 'horizontal')
    expect(handle).toHaveAttribute('aria-valuenow', '58')
    fireEvent.keyDown(handle, { key: 'ArrowUp' })
    fireEvent.keyDown(handle, { key: 'ArrowDown', shiftKey: true })
    fireEvent.doubleClick(handle)

    expect(onChange).toHaveBeenNthCalledWith(1, 57)
    expect(onChange).toHaveBeenNthCalledWith(2, 63)
    expect(onReset).toHaveBeenCalledOnce()
  })

  it('converts pointer movement into a controlled percentage and clears lost capture', () => {
    const onChange = vi.fn()
    render(
      <div style={{ height: '400px' }}>
        <HorizontalResizeHandle
          label="Resize React rows"
          value={58}
          minimum={30}
          maximum={75}
          onChange={onChange}
          onReset={vi.fn()}
        />
      </div>,
    )
    const handle = screen.getByRole('separator')
    const container = handle.parentElement
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      height: 400,
    })
    vi.spyOn(handle, 'getBoundingClientRect').mockReturnValue({ top: 328 })
    handle.setPointerCapture = vi.fn()
    handle.hasPointerCapture = vi.fn(() => true)
    handle.releasePointerCapture = vi.fn()

    dispatchPointerEvent(handle, 'pointerdown', { pointerId: 4, clientY: 332 })
    dispatchPointerEvent(handle, 'pointermove', { pointerId: 4, clientY: 372 })
    dispatchPointerEvent(handle, 'pointerup', { pointerId: 4, clientY: 372 })

    expect(onChange).toHaveBeenCalledWith(67)
    expect(handle.releasePointerCapture).toHaveBeenCalledWith(4)

    dispatchPointerEvent(handle, 'lostpointercapture', { pointerId: 4, clientY: 400 })
    dispatchPointerEvent(handle, 'pointermove', { pointerId: 4, clientY: 440 })
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
