export const DEFAULT_EDITOR_WIDTHS = Object.freeze([33.3, 33.3, 33.4])
export const DEFAULT_PREVIEW_WIDTH = 67.3
export const EDITOR_MIN_WIDTHS = Object.freeze([240, 240, 240])
export const OUTPUT_MIN_WIDTHS = Object.freeze([360, 280])
export const RESIZE_HANDLE_WIDTH = 12

const TOTAL_UNITS = 1000
const round = (value) => Math.round(value * 10) / 10
const clamp = (value, minimum, maximum) =>
  Math.min(maximum, Math.max(minimum, value))
const sumWidths = (widths) => widths.reduce((sum, width) => sum + width, 0)

function apportion(totalUnits, weights) {
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0)
  const shares = weights.map((weight, index) => {
    const exact = weightTotal > 0
      ? weight / weightTotal * totalUnits
      : totalUnits / weights.length
    return { index, units: Math.floor(exact), remainder: exact % 1 }
  })
  let remaining = totalUnits - shares.reduce((sum, share) => sum + share.units, 0)

  shares
    .sort((left, right) =>
      right.remainder - left.remainder || left.index - right.index)
    .forEach((share) => {
      if (remaining <= 0) return
      share.units += 1
      remaining -= 1
    })

  return shares
    .sort((left, right) => left.index - right.index)
    .map((share) => share.units)
}

function normalizeToUnits(widths) {
  if (
    !Array.isArray(widths) ||
    widths.some((width) => !Number.isFinite(width) || width <= 0)
  ) {
    return null
  }
  const total = widths.reduce((sum, width) => sum + width, 0)
  if (!Number.isFinite(total) || total <= 0) return null

  const units = apportion(TOTAL_UNITS, widths)
  return units.some((unit) => unit <= 0) ? null : units
}

function percentagesFromUnits(units) {
  const widths = units.map((unit) => unit / 10)
  if (sumWidths(widths) !== 100) {
    widths[widths.length - 1] = round(100 - widths
      .slice(0, -1)
      .reduce((sum, width) => sum + width, 0))
  }
  return widths
}

function minimumUnits(minimumPixels, availableWidth) {
  if (availableWidth <= 0) return minimumPixels.map(() => 0)
  return minimumPixels.map((pixels) =>
    Math.ceil(pixels / availableWidth * TOTAL_UNITS))
}

export function widthsEqual(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  )
}

export function normalizeWidths(value, defaults) {
  if (!Array.isArray(value) || value.length !== defaults.length) {
    return [...defaults]
  }
  const units = normalizeToUnits(value)
  return units ? percentagesFromUnits(units) : [...defaults]
}

export function normalizePreviewWidth(value) {
  if (!Number.isFinite(value) || value <= 0 || value >= 100) {
    return DEFAULT_PREVIEW_WIDTH
  }
  const normalized = round(value)
  return normalized > 0 && normalized < 100
    ? normalized
    : DEFAULT_PREVIEW_WIDTH
}

export function getAvailablePanelWidth(containerWidth, handleCount) {
  return Math.max(0, containerWidth - handleCount * RESIZE_HANDLE_WIDTH)
}

export function constrainWidths(widths, minimumPixels, availableWidth) {
  const normalizedUnits = normalizeToUnits(widths) ||
    apportion(TOTAL_UNITS, widths.map(() => 1))

  const minimums = minimumUnits(minimumPixels, availableWidth)
  const minimumTotal = minimums.reduce((sum, minimum) => sum + minimum, 0)
  if (availableWidth <= 0 || minimumTotal > TOTAL_UNITS) {
    return percentagesFromUnits(normalizedUnits)
  }

  const remaining = TOTAL_UNITS - minimumTotal
  const extras = normalizedUnits.map((unit, index) =>
    Math.max(0, unit - minimums[index]))
  const additions = apportion(remaining, extras)
  return percentagesFromUnits(minimums.map((minimum, index) =>
    minimum + additions[index]))
}

export function resizeAdjacentWidths(
  startWidths,
  pairIndex,
  deltaPercent,
  minimumPixels,
  availableWidth,
) {
  const constrained = constrainWidths(
    startWidths,
    minimumPixels,
    availableWidth,
  )
  const units = normalizeToUnits(constrained)
  if (!units) return constrained

  const minimums = minimumUnits(minimumPixels, availableWidth)
  const pairTotal = units[pairIndex] + units[pairIndex + 1]
  const nextLeft = clamp(
    units[pairIndex] + Math.round(deltaPercent * 10),
    minimums[pairIndex],
    pairTotal - minimums[pairIndex + 1],
  )
  const result = [...units]
  result[pairIndex] = nextLeft
  result[pairIndex + 1] = pairTotal - nextLeft
  return percentagesFromUnits(result)
}

export function getSeparatorValue(widths, pairIndex) {
  return round(
    widths
      .slice(0, pairIndex + 1)
      .reduce((sum, width) => sum + width, 0),
  )
}
