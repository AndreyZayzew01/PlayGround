import { useRef, useState } from 'react'
import PropTypes from 'prop-types'

export function VerticalResizeHandle({
  label,
  value,
  minimum,
  maximum,
  onResizeStart,
  onResize,
  onResizeEnd,
  onStep,
  onReset,
}) {
  const dragRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)

  function finishPointer(event) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    setIsDragging(false)
    onResizeEnd()
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId)
      } catch {
        // The browser may release capture between the check and this call.
      }
    }
  }

  return (
    <div
      className={`vertical-resize-handle${
        isDragging ? ' vertical-resize-handle--dragging' : ''
      }`}
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={Math.round(minimum * 10) / 10}
      aria-valuemax={Math.round(maximum * 10) / 10}
      aria-valuenow={Math.round(value * 10) / 10}
      tabIndex={0}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        const direction = event.key === 'ArrowLeft' ? -1 : 1
        onStep(direction * (event.shiftKey ? 5 : 1))
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        dragRef.current = { pointerId: event.pointerId, startX: event.clientX }
        setIsDragging(true)
        onResizeStart()
        event.currentTarget.setPointerCapture?.(event.pointerId)
        event.preventDefault()
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current
        if (drag?.pointerId === event.pointerId) {
          onResize(event.clientX - drag.startX)
        }
      }}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onLostPointerCapture={(event) => {
        if (dragRef.current?.pointerId === event.pointerId) {
          dragRef.current = null
          setIsDragging(false)
          onResizeEnd()
        }
      }}
    >
      <span aria-hidden="true" />
    </div>
  )
}

VerticalResizeHandle.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.number.isRequired,
  minimum: PropTypes.number.isRequired,
  maximum: PropTypes.number.isRequired,
  onResizeStart: PropTypes.func.isRequired,
  onResize: PropTypes.func.isRequired,
  onResizeEnd: PropTypes.func.isRequired,
  onStep: PropTypes.func.isRequired,
  onReset: PropTypes.func.isRequired,
}
