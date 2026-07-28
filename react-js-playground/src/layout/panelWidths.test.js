import { describe, expect, it } from 'vitest'
import {
  DEFAULT_EDITOR_WIDTHS,
  DEFAULT_PREVIEW_WIDTH,
  constrainWidths,
  getAvailablePanelWidth,
  getSeparatorValue,
  normalizePreviewWidth,
  normalizeWidths,
  resizeAdjacentWidths,
  widthsEqual,
} from './panelWidths.js'

describe('panel width calculations', () => {
  it('normalizes valid widths to an exact total of 100', () => {
    expect(normalizeWidths([2, 3, 5], DEFAULT_EDITOR_WIDTHS))
      .toEqual([20, 30, 50])
  })

  it.each([
    [null],
    [[50, 50]],
    [[0, 50, 50]],
    [[Number.NaN, 50, 50]],
    [[Number.POSITIVE_INFINITY, 20, 30]],
  ])('falls back for invalid widths: %j', (value) => {
    expect(normalizeWidths(value, DEFAULT_EDITOR_WIDTHS))
      .toEqual(DEFAULT_EDITOR_WIDTHS)
  })

  it.each([
    [undefined, DEFAULT_PREVIEW_WIDTH],
    [Number.NaN, DEFAULT_PREVIEW_WIDTH],
    [-1, DEFAULT_PREVIEW_WIDTH],
    [100, DEFAULT_PREVIEW_WIDTH],
    [62.345, 62.3],
  ])('normalizes preview width %s to %s', (value, expected) => {
    expect(normalizePreviewWidth(value)).toBe(expected)
  })

  it('subtracts fixed handles from the measurable panel width', () => {
    expect(getAvailablePanelWidth(1200, 2)).toBe(1176)
    expect(getAvailablePanelWidth(10, 2)).toBe(0)
  })

  it('constrains narrow panels while preserving a total of 100', () => {
    const result = constrainWidths([10, 45, 45], [240, 240, 240], 960)
    expect(result[0]).toBe(25)
    expect(result.reduce((sum, value) => sum + value, 0)).toBe(100)
  })

  it('keeps constrained widths at or above non-integer pixel minimums', () => {
    const availableWidth = 1176
    const minimumPixels = [240, 240, 240]
    const result = constrainWidths(
      [1, 40, 59],
      minimumPixels,
      availableWidth,
    )

    expect(result.every((width, index) =>
      width * availableWidth / 100 >= minimumPixels[index],
    )).toBe(true)
  })

  it('falls back when a finite width total overflows', () => {
    expect(normalizeWidths(
      [Number.MAX_VALUE, Number.MAX_VALUE, Number.MAX_VALUE],
      DEFAULT_EDITOR_WIDTHS,
    )).toEqual(DEFAULT_EDITOR_WIDTHS)
  })

  it('changes only the selected adjacent pair', () => {
    const result = resizeAdjacentWidths(
      [33.3, 33.3, 33.4],
      0,
      10,
      [240, 240, 240],
      1200,
    )
    expect(result).toEqual([43.3, 23.3, 33.4])
  })

  it('stops an adjacent resize at both minimum widths', () => {
    expect(resizeAdjacentWidths(
      [33.3, 33.3, 33.4],
      1,
      50,
      [240, 240, 240],
      1200,
    )).toEqual([33.3, 46.7, 20])
  })

  it('preserves pixel minimums and pair totals during a resize', () => {
    const startWidths = [33.3, 33.3, 33.4]
    const minimumPixels = [240, 240, 240]
    const availableWidth = 1176
    const result = resizeAdjacentWidths(
      startWidths,
      0,
      -50,
      minimumPixels,
      availableWidth,
    )

    expect(result.every((width, index) =>
      width * availableWidth / 100 >= minimumPixels[index],
    )).toBe(true)
    expect(result[0] + result[1]).toBeCloseTo(
      startWidths[0] + startWidths[1],
      10,
    )
    expect(result.reduce((sum, width) => sum + width, 0)).toBeCloseTo(100, 10)
  })

  it('reports cumulative separator positions and stable equality', () => {
    expect(getSeparatorValue([33.3, 33.3, 33.4], 0)).toBe(33.3)
    expect(getSeparatorValue([33.3, 33.3, 33.4], 1)).toBe(66.6)
    expect(widthsEqual([33.3, 33.3, 33.4], [33.3, 33.3, 33.4])).toBe(true)
    expect(widthsEqual([33.3, 33.3, 33.4], [33.4, 33.2, 33.4])).toBe(false)
  })
})
