import {
  Children,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import PropTypes from 'prop-types'
import {
  RESIZE_HANDLE_WIDTH,
  constrainWidths,
  getAvailablePanelWidth,
  getSeparatorValue,
  normalizeWidths,
  resizeAdjacentWidths,
  widthsEqual,
} from './panelWidths.js'
import { VerticalResizeHandle } from './VerticalResizeHandle.jsx'

const MOBILE_MEDIA_QUERY = '(max-width: 899px)'

const sumThrough = (widths, index) =>
  index < 0 ? 0 : getSeparatorValue(widths, index)

export function ResizablePanelGroup({
  className,
  widths,
  minimumWidths,
  defaultWidths,
  labels,
  onChange,
  children,
}) {
  const containerRef = useRef(null)
  const dragWidthsRef = useRef(null)
  const [measuredWidth, setMeasuredWidth] = useState(0)
  const panels = Children.toArray(children)
  const normalizedWidths = useMemo(
    () => normalizeWidths(widths, defaultWidths),
    [widths, defaultWidths],
  )
  const constraintInputsRef = useRef({
    minimumWidths,
    normalizedWidths,
    onChange,
  })
  const handleCount = panels.length - 1
  const columns = normalizedWidths
    .map((width, index) =>
      `minmax(${minimumWidths[index]}px, ${width}fr)`)
    .join(` ${RESIZE_HANDLE_WIDTH}px `)

  const availableWidth = useCallback(() => {
    const containerWidth =
      containerRef.current?.getBoundingClientRect().width ?? 0
    return getAvailablePanelWidth(containerWidth, handleCount)
  }, [handleCount])

  function resizeFrom(startWidths, pairIndex, deltaPercent) {
    const available = availableWidth()
    if (available <= 0) return
    onChange(resizeAdjacentWidths(
      startWidths,
      pairIndex,
      deltaPercent,
      minimumWidths,
      available,
    ))
  }

  useLayoutEffect(() => {
    constraintInputsRef.current = {
      minimumWidths,
      normalizedWidths,
      onChange,
    }
  }, [minimumWidths, normalizedWidths, onChange])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined
    const mediaQueryList = typeof window.matchMedia === 'function'
      ? window.matchMedia(MOBILE_MEDIA_QUERY)
      : null
    const syncConstraints = () => {
      if (mediaQueryList?.matches) return
      const available = availableWidth()
      setMeasuredWidth(available)
      const {
        minimumWidths: currentMinimumWidths,
        normalizedWidths: currentWidths,
        onChange: currentOnChange,
      } = constraintInputsRef.current
      const next = constrainWidths(
        currentWidths,
        currentMinimumWidths,
        available,
      )
      if (!widthsEqual(next, currentWidths)) currentOnChange(next)
    }
    syncConstraints()
    mediaQueryList?.addEventListener('change', syncConstraints)
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', syncConstraints)
      return () => {
        mediaQueryList?.removeEventListener('change', syncConstraints)
        window.removeEventListener('resize', syncConstraints)
      }
    }
    const observer = new ResizeObserver(syncConstraints)
    observer.observe(container)
    return () => {
      mediaQueryList?.removeEventListener('change', syncConstraints)
      observer.disconnect()
    }
  }, [availableWidth])

  const content = []
  panels.forEach((panel, pairIndex) => {
    content.push(panel)
    if (pairIndex >= handleCount) return

    const currentWidth = measuredWidth
    const minimums = minimumWidths.map((pixels) =>
      currentWidth > 0 ? (pixels / currentWidth) * 100 : 0)
    const value = getSeparatorValue(normalizedWidths, pairIndex)
    const minimum =
      sumThrough(normalizedWidths, pairIndex - 1) + minimums[pairIndex]
    const maximum =
      sumThrough(normalizedWidths, pairIndex + 1) -
      minimums[pairIndex + 1]

    content.push(
      <VerticalResizeHandle
        key={`resize-${pairIndex}`}
        label={labels[pairIndex]}
        value={value}
        minimum={minimum}
        maximum={maximum}
        onResizeStart={() => {
          dragWidthsRef.current = [...normalizedWidths]
        }}
        onResize={(deltaX) => {
          const measured = availableWidth()
          if (measured <= 0 || !dragWidthsRef.current) return
          resizeFrom(
            dragWidthsRef.current,
            pairIndex,
            (deltaX / measured) * 100,
          )
        }}
        onResizeEnd={() => {
          dragWidthsRef.current = null
        }}
        onStep={(deltaPercent) => {
          resizeFrom(normalizedWidths, pairIndex, deltaPercent)
        }}
        onReset={() => onChange([...defaultWidths])}
      />,
    )
  })

  return (
    <div
      ref={containerRef}
      className={`resizable-panel-group ${className}`}
      style={{ '--panel-columns': columns }}
    >
      {content}
    </div>
  )
}

ResizablePanelGroup.propTypes = {
  className: PropTypes.string.isRequired,
  widths: PropTypes.arrayOf(PropTypes.number).isRequired,
  minimumWidths: PropTypes.arrayOf(PropTypes.number).isRequired,
  defaultWidths: PropTypes.arrayOf(PropTypes.number).isRequired,
  labels: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
  children: PropTypes.node.isRequired,
}
