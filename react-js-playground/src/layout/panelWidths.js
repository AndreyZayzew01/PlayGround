export const DEFAULT_EDITOR_WIDTHS = Object.freeze([33.3, 33.3, 33.4])
export const DEFAULT_PREVIEW_WIDTH = 67.3
export const EDITOR_MIN_WIDTHS = Object.freeze([240, 240, 240])
export const OUTPUT_MIN_WIDTHS = Object.freeze([360, 280])
export const RESIZE_HANDLE_WIDTH = 12

const round = (value) => Math.round(value * 10) / 10
const clamp = (value, minimum, maximum) =>
  Math.min(maximum, Math.max(minimum, value))

export function widthsEqual(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  )
}

export function normalizeWidths(value, defaults) {
  if (
    !Array.isArray(value) ||
    value.length !== defaults.length ||
    value.some((width) => !Number.isFinite(width) || width <= 0)
  ) {
    return [...defaults]
  }
  const total = value.reduce((sum, width) => sum + width, 0)
  if (!Number.isFinite(total) || total <= 0) return [...defaults]
  const normalized = value.map((width) => round((width / total) * 100))
  normalized[normalized.length - 1] = round(
    100 - normalized.slice(0, -1).reduce((sum, width) => sum + width, 0),
  )
  return normalized
}

export function normalizePreviewWidth(value) {
  return Number.isFinite(value) && value > 0 && value < 100
    ? round(value)
    : DEFAULT_PREVIEW_WIDTH
}

export function getAvailablePanelWidth(containerWidth, handleCount) {
  return Math.max(0, containerWidth - handleCount * RESIZE_HANDLE_WIDTH)
}

function minimumPercentages(minimumPixels, availableWidth) {
  if (availableWidth <= 0) return minimumPixels.map(() => 0)
  return minimumPixels.map((pixels) => (pixels / availableWidth) * 100)
}

export function constrainWidths(widths, minimumPixels, availableWidth) {
  const normalized = normalizeWidths(widths, widths)
  const minimums = minimumPercentages(minimumPixels, availableWidth)
  const minimumTotal = minimums.reduce((sum, width) => sum + width, 0)
  if (availableWidth <= 0 || minimumTotal >= 100) return normalized

  const extras = normalized.map((width, index) =>
    Math.max(0, width - minimums[index]))
  const extrasTotal = extras.reduce((sum, width) => sum + width, 0)
  const remaining = 100 - minimumTotal
  const constrained = minimums.map((minimum, index) =>
    minimum + (extrasTotal > 0
      ? (extras[index] / extrasTotal) * remaining
      : remaining / minimums.length))
  constrained[constrained.length - 1] = 100 -
    constrained.slice(0, -1).reduce((sum, width) => sum + width, 0)
  return constrained
}

export function resizeAdjacentWidths(
  startWidths,
  pairIndex,
  deltaPercent,
  minimumPixels,
  availableWidth,
) {
  const widths = constrainWidths(startWidths, minimumPixels, availableWidth)
  const minimums = minimumPercentages(minimumPixels, availableWidth)
  const pairTotal = widths[pairIndex] + widths[pairIndex + 1]
  const nextLeft = clamp(
    widths[pairIndex] + deltaPercent,
    minimums[pairIndex],
    pairTotal - minimums[pairIndex + 1],
  )
  const result = [...widths]
  const roundedLeft = round(nextLeft)
  const roundedRight = round(pairTotal - roundedLeft)
  if (
    roundedLeft >= minimums[pairIndex] &&
    roundedRight >= minimums[pairIndex + 1]
  ) {
    result[pairIndex] = roundedLeft
    result[pairIndex + 1] = roundedRight
  } else {
    result[pairIndex] = nextLeft
    result[pairIndex + 1] = pairTotal - nextLeft
  }
  result.forEach((width, index) => {
    if (index === pairIndex || index === pairIndex + 1) return
    const rounded = round(width)
    result[index] = rounded >= minimums[index] ? rounded : width
  })
  return result
}

export function getSeparatorValue(widths, pairIndex) {
  return round(
    widths
      .slice(0, pairIndex + 1)
      .reduce((sum, width) => sum + width, 0),
  )
}
