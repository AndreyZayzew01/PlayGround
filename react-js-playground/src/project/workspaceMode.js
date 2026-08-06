export const WORKSPACE_MODE_WEB = 'web'
export const WORKSPACE_MODE_JAVASCRIPT = 'javascript'
export const WORKSPACE_MODE_REACT = 'react'

const workspaceModes = new Set([
  WORKSPACE_MODE_WEB,
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_REACT,
])

export function normalizeWorkspaceMode(value) {
  return workspaceModes.has(value) ? value : WORKSPACE_MODE_WEB
}
