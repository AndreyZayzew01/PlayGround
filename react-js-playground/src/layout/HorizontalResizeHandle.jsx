import { useRef, useState } from 'react'
import PropTypes from 'prop-types'

const clamp = (value, minimum, maximum) =>
  Math.min(maximum, Math.max(minimum, Math.round(value * 10) / 10))

export function HorizontalResizeHandle({ label, value, minimum, maximum, onChange, onReset }) {
  const dragRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)

  function finishPointer(event) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    setIsDragging(false)
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId)
      } catch {
        // Pointer capture may be released between the check and release.
      }
    }
  }

  return (
    <div
      className={`workspace-separator${isDragging ? ' workspace-separator--dragging' : ''}`}
      role="separator"
      aria-label={label}
      aria-orientation="horizontal"
      aria-valuemin={minimum}
      aria-valuemax={maximum}
      aria-valuenow={value}
      tabIndex={0}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
        event.preventDefault()
        const step = event.shiftKey ? 5 : 1
        const direction = event.key === 'ArrowUp' ? -1 : 1
        onChange(clamp(value + direction * step, minimum, maximum))
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        const bounds = event.currentTarget.getBoundingClientRect()
        dragRef.current = { pointerId: event.pointerId, grabOffset: event.clientY - bounds.top }
        setIsDragging(true)
        event.currentTarget.setPointerCapture?.(event.pointerId)
        event.preventDefault()
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current
        const workspace = event.currentTarget.parentElement
        if (drag?.pointerId !== event.pointerId || !workspace) return
        const bounds = workspace.getBoundingClientRect()
        if (bounds.height <= 0) return
        const separatorTop = event.clientY - drag.grabOffset
        onChange(clamp((separatorTop - bounds.top) / bounds.height * 100, minimum, maximum))
      }}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onLostPointerCapture={(event) => {
        if (dragRef.current?.pointerId === event.pointerId) {
          dragRef.current = null
          setIsDragging(false)
        }
      }}
    >
      <span aria-hidden="true" />
    </div>
  )
}

HorizontalResizeHandle.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.number.isRequired,
  minimum: PropTypes.number.isRequired,
  maximum: PropTypes.number.isRequired,
  onChange: PropTypes.func.isRequired,
  onReset: PropTypes.func.isRequired,
}
