import { describe, expect, it } from 'vitest'
import {
  normalizeWorkspaceMode,
  WORKSPACE_MODE_REACT,
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_WEB,
} from './workspaceMode.js'

describe('workspaceMode', () => {
  it.each([
    [WORKSPACE_MODE_WEB, WORKSPACE_MODE_WEB],
    [WORKSPACE_MODE_JAVASCRIPT, WORKSPACE_MODE_JAVASCRIPT],
    [WORKSPACE_MODE_REACT, WORKSPACE_MODE_REACT],
    ['unknown', WORKSPACE_MODE_WEB],
    [undefined, WORKSPACE_MODE_WEB],
  ])('normalizes %s to %s', (value, expected) => {
    expect(normalizeWorkspaceMode(value)).toBe(expected)
  })
})
