import { act, renderHook, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultProject } from '../project/defaultProject.js'
import { createDefaultReactProject } from './reactProjectModel.js'
import { compileReactProject } from './compileReactProject.js'
import { useReactWorkspace } from './useReactWorkspace.js'

vi.mock('./compileReactProject.js', () => ({ compileReactProject: vi.fn() }))

const compiled = {
  ok: true,
  entry: 'src/main.jsx',
  modules: { 'src/main.jsx': { code: 'module.exports = {}', dependencies: {} } },
  css: '',
  sources: { 'src/main.jsx': 'export default null' },
}

function useHarness(overrides = {}) {
  const [project, updateProject] = useState(() => ({
    ...createDefaultProject('en'),
    reactProject: createDefaultReactProject(),
    ...overrides,
  }))
  const workspace = useReactWorkspace({
    project,
    updateProject,
    language: 'en',
    autoRun: false,
    autoFormat: false,
  })
  return { project, workspace }
}

describe('useReactWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  it('compiles a manual React run and exposes its isolated descriptor', async () => {
    compileReactProject.mockResolvedValue(compiled)
    const { result } = renderHook(() => useHarness())

    await act(async () => {
      await result.current.workspace.runProject()
    })

    expect(compileReactProject).toHaveBeenCalledWith(result.current.project.reactProject)
    expect(result.current.workspace.run).toEqual(expect.objectContaining({
      channel: 'react-playground',
      entry: 'src/main.jsx',
      modules: compiled.modules,
    }))
  })

  it('preserves successful output when a later compilation fails', async () => {
    compileReactProject.mockResolvedValueOnce(compiled).mockResolvedValueOnce({
      ok: false,
      diagnostics: [{
        code: 'react.syntax',
        source: 'src/App.jsx',
        message: 'Unexpected token',
      }],
    })
    const { result } = renderHook(() => useHarness())

    await act(async () => {
      await result.current.workspace.runProject()
    })
    const successfulRun = result.current.workspace.run
    act(() => {
      result.current.workspace.handlePreviewEvent({
        type: 'console',
        runId: successfulRun.runId,
        token: successfulRun.token,
        generation: successfulRun.generation,
        level: 'log',
        args: ['kept output'],
      })
    })
    await act(async () => {
      await result.current.workspace.runProject()
    })

    expect(result.current.workspace.run).toBe(successfulRun)
    expect(result.current.workspace.logs).toEqual([
      expect.objectContaining({ args: ['kept output'] }),
    ])
    expect(result.current.workspace.diagnostics).toEqual([
      expect.objectContaining({
        message: 'Unexpected token',
        explanation: 'Could not compile the React project',
      }),
    ])
  })

  it('clears the previous React execution before replacing the project', async () => {
    compileReactProject.mockResolvedValue(compiled)
    const { result } = renderHook(() => useHarness())

    await act(async () => {
      await result.current.workspace.runProject()
    })
    const successfulRun = result.current.workspace.run
    act(() => {
      result.current.workspace.handlePreviewEvent({
        type: 'console',
        runId: successfulRun.runId,
        token: successfulRun.token,
        generation: successfulRun.generation,
        level: 'log',
        args: ['old project'],
      })
      result.current.workspace.onDiagnosticsChange('src/App.jsx', [{
        code: 'react.syntax',
        source: 'src/App.jsx',
        message: 'Old diagnostic',
      }])
      result.current.workspace.clearExecution()
    })

    expect(result.current.workspace.run).toBeNull()
    expect(result.current.workspace.logs).toEqual([])
    expect(result.current.workspace.diagnostics).toEqual([])
  })

  it('formats every supported React file without replacing a changed file', async () => {
    const { result } = renderHook(() => useHarness())
    await act(async () => {
      await result.current.workspace.formatAll()
    })

    await waitFor(() => {
      expect(result.current.project.reactProject.files['src/App.jsx'].content)
        .toContain('export default function App')
    })
  })

  it('opens a positioned diagnostic in its file and exposes a reveal range', () => {
    const { result } = renderHook(() => useHarness())
    act(() => {
      result.current.workspace.handleOpenDiagnostic({
        source: 'src/styles.css',
        from: 3,
        to: 5,
      })
    })

    expect(result.current.project.reactProject.activeFile).toBe('src/styles.css')
    expect(result.current.workspace.reveal).toEqual({
      source: 'src/styles.css',
      from: 3,
      to: 5,
    })
  })
})
