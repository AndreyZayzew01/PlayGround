import { EditorView } from '@codemirror/view'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createDefaultReactProject } from './reactProjectModel.js'
import { ReactWorkspace } from './ReactWorkspace.jsx'

function createProps(overrides = {}) {
  return {
    language: 'en',
    project: createDefaultReactProject(),
    diagnostics: [],
    reveal: null,
    logs: [],
    run: null,
    successfulRun: null,
    previewError: null,
    onProjectChange: vi.fn(),
    onRun: vi.fn(),
    onFormatFile: vi.fn(),
    onEditorBlur: vi.fn(),
    onDiagnosticsChange: vi.fn(),
    onOpenDiagnostic: vi.fn(),
    onPreviewEvent: vi.fn(),
    ...overrides,
  }
}

function DrawerHarness() {
  const [project, setProject] = useState(createDefaultReactProject)
  return <ReactWorkspace {...createProps({ project, onProjectChange: setProject })} />
}

describe('ReactWorkspace', () => {
  it('composes Explorer and Editor above Preview and Output', () => {
    const props = createProps()
    const { container } = render(<ReactWorkspace {...props} />)
    const workspace = container.querySelector('.react-workspace')

    expect(workspace).toHaveStyle({ '--react-split-ratio': '58%' })
    expect(workspace.querySelector('.react-workspace__top'))
      .toContainElement(screen.getByRole('tree'))
    expect(workspace.querySelector('.react-workspace__top'))
      .toContainElement(screen.getByRole('tablist', { name: 'Open files' }))
    expect(workspace.querySelector('.react-workspace__bottom'))
      .toContainElement(screen.getByTitle('React preview'))
    expect(workspace.querySelector('.react-workspace__bottom'))
      .toContainElement(screen.getByRole('tablist', { name: 'Output' }))
    expect(screen.queryByRole('tab', { name: 'Result' })).not.toBeInTheDocument()
  })

  it('keeps explorer, row split, and preview widths controlled independently', () => {
    const onProjectChange = vi.fn()
    const project = {
      ...createDefaultReactProject(),
      explorerWidth: 27,
      splitRatio: 61,
      previewWidth: 63,
    }
    render(<ReactWorkspace {...createProps({ project, onProjectChange })} />)

    const explorerHandle = screen.getByRole('separator', {
      name: 'Resize explorer and editor',
    })
    const rowsHandle = screen.getByRole('separator', {
      name: 'Resize React rows',
    })
    const previewHandle = screen.getByRole('separator', {
      name: 'Resize preview and output',
    })
    vi.spyOn(explorerHandle.parentElement, 'getBoundingClientRect').mockReturnValue({
      width: 1200,
    })
    vi.spyOn(previewHandle.parentElement, 'getBoundingClientRect').mockReturnValue({
      width: 1200,
    })

    fireEvent.keyDown(explorerHandle, { key: 'ArrowRight' })
    fireEvent.keyDown(rowsHandle, { key: 'ArrowDown' })
    fireEvent.keyDown(previewHandle, { key: 'ArrowLeft' })

    expect(onProjectChange).toHaveBeenCalledWith(expect.objectContaining({
      explorerWidth: 28,
      splitRatio: 61,
      previewWidth: 63,
    }))
    expect(onProjectChange).toHaveBeenCalledWith(expect.objectContaining({
      explorerWidth: 27,
      splitRatio: 62,
      previewWidth: 63,
    }))
    expect(onProjectChange).toHaveBeenCalledWith(expect.objectContaining({
      explorerWidth: 27,
      splitRatio: 61,
      previewWidth: 62,
    }))

    fireEvent.doubleClick(rowsHandle)
    expect(onProjectChange).toHaveBeenLastCalledWith(expect.objectContaining({
      splitRatio: 58,
    }))
  })

  it('updates the active virtual file when JSX changes in the editor', () => {
    const onProjectChange = vi.fn()
    const project = {
      ...createDefaultReactProject(),
      activeFile: 'src/App.jsx',
      openFiles: ['src/App.jsx'],
    }
    render(<ReactWorkspace {...createProps({ project, onProjectChange })} />)
    const editor = EditorView.findFromDOM(
      screen.getByLabelText('src/App.jsx code editor'),
    )

    act(() => {
      editor.dispatch({
        changes: {
          from: 0,
          to: editor.state.doc.length,
          insert: 'export default function App() { return <h1>Changed</h1> }',
        },
      })
    })

    expect(onProjectChange).toHaveBeenCalledWith(expect.objectContaining({
      files: expect.objectContaining({
        'src/App.jsx': expect.objectContaining({
          content: 'export default function App() { return <h1>Changed</h1> }',
        }),
      }),
    }))
  })

  it('shows a detailed preview error and opens its source in the editor', async () => {
    const user = userEvent.setup()
    const onOpenDiagnostic = vi.fn()
    const previewError = {
      id: 'src/App.jsx|useref is not defined|4|3',
      source: 'src/App.jsx',
      line: 4,
      column: 3,
      explanation: 'The “useRef” hook is used without importing it from React',
      suggestion: "Add: import { useRef } from 'react'",
      message: 'useRef is not defined',
    }
    render(<ReactWorkspace {...createProps({
      diagnostics: [previewError],
      previewError,
      onOpenDiagnostic,
    })} />)

    expect(screen.getByRole('alert')).toHaveTextContent(previewError.explanation)
    await user.click(screen.getByRole('button', { name: 'Open in editor' }))
    expect(onOpenDiagnostic).toHaveBeenCalledWith(previewError)
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Errors/ }))
        .toHaveAttribute('aria-selected', 'true')
    })
  })

  it('opens and closes the mobile Files drawer with managed focus', async () => {
    const user = userEvent.setup()
    render(<DrawerHarness />)
    const filesButton = screen.getByRole('button', { name: 'Files' })

    expect(filesButton).toHaveAttribute('aria-expanded', 'false')
    expect(filesButton).toHaveAttribute('aria-controls', 'react-files-drawer')
    await user.click(filesButton)

    const drawer = screen.getByRole('dialog', { name: 'Files' })
    expect(filesButton).toHaveAttribute('aria-expanded', 'true')
    expect(drawer).toHaveFocus()

    fireEvent.keyDown(drawer, { key: 'Escape' })
    expect(filesButton).toHaveAttribute('aria-expanded', 'false')
    expect(filesButton).toHaveFocus()
  })

  it('closes Files after opening a file and moves focus to its editor', async () => {
    const user = userEvent.setup()
    render(<DrawerHarness />)
    const filesButton = screen.getByRole('button', { name: 'Files' })
    await user.click(filesButton)

    await user.click(screen.getByRole('treeitem', { name: 'App.jsx' }))

    await waitFor(() => {
      expect(filesButton).toHaveAttribute('aria-expanded', 'false')
      expect(screen.getByLabelText('src/App.jsx code editor')).toHaveFocus()
    })
  })
})
