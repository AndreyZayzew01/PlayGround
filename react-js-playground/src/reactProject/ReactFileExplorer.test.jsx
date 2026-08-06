import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createDefaultReactProject } from './defaultReactProject.js'
import { ReactFileExplorer } from './ReactFileExplorer.jsx'

function renderExplorer(overrides = {}) {
  const project = structuredClone(createDefaultReactProject())
  const props = {
    language: 'en',
    project,
    selectedPath: 'src',
    onSelectPath: vi.fn(),
    onOpenFile: vi.fn(),
    onToggleFolder: vi.fn(),
    onCreateNode: vi.fn(() => ({ ok: true, project })),
    onRenameNode: vi.fn(() => ({ ok: true, project })),
    onDeleteNode: vi.fn(() => ({ ok: true, project })),
    ...overrides,
  }

  return { ...render(<ReactFileExplorer {...props} />), props }
}

describe('ReactFileExplorer', () => {
  it('falls back to the root creation parent when selectedPath is null', async () => {
    const user = userEvent.setup()
    let rendered

    expect(() => {
      rendered = renderExplorer({ selectedPath: null })
    }).not.toThrow()

    await user.click(screen.getByRole('button', { name: 'Add file' }))
    await user.type(screen.getByRole('textbox', { name: 'Add file' }), 'New.jsx')
    await user.click(screen.getByRole('button', { name: 'Add file' }))

    expect(rendered.props.onCreateNode).toHaveBeenCalledWith(
      'src',
      'New.jsx',
      'file',
    )
  })

  it('renders folders first and delegates folder toggling and file opening', async () => {
    const user = userEvent.setup()
    const { props } = renderExplorer()

    expect(screen.getByRole('tree', { name: 'Files' })).toBeInTheDocument()
    expect(
      screen.getAllByRole('treeitem').map((item) => item.textContent),
    ).toEqual(['src', 'components', 'Counter.jsx', 'App.jsx', 'main.jsx', 'styles.css'])

    const components = screen.getByRole('treeitem', { name: 'components' })
    expect(components).toHaveAttribute('aria-expanded', 'true')
    await user.click(components)
    expect(props.onSelectPath).toHaveBeenCalledWith('src/components')
    expect(props.onToggleFolder).toHaveBeenCalledWith('src/components')

    await user.click(screen.getByRole('treeitem', { name: 'main.jsx' }))
    expect(props.onSelectPath).toHaveBeenCalledWith('src/main.jsx')
    expect(props.onOpenFile).toHaveBeenCalledWith('src/main.jsx')
  })

  it('uses a flattened visible tree for roving keyboard navigation', async () => {
    const user = userEvent.setup()
    const project = structuredClone(createDefaultReactProject())
    const onSelectPath = vi.fn()
    const onToggleFolder = vi.fn()
    renderExplorer({ project, onSelectPath, onToggleFolder })

    const src = screen.getByRole('treeitem', { name: 'src' })
    src.focus()
    expect(src).toHaveAttribute('tabindex', '0')

    await user.keyboard('{ArrowDown}')
    const components = screen.getByRole('treeitem', { name: 'components' })
    expect(components).toHaveFocus()
    expect(onSelectPath).toHaveBeenLastCalledWith('src/components')

    await user.keyboard('{ArrowUp}')
    expect(src).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('treeitem', { name: 'styles.css' })).toHaveFocus()
    await user.keyboard('{Home}')
    expect(src).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(components).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(onToggleFolder).toHaveBeenCalledWith('src/components')
  })

  it('expands a collapsed folder with ArrowRight and moves left to its parent', async () => {
    const user = userEvent.setup()
    const project = structuredClone(createDefaultReactProject())
    project.expandedFolders = ['src']
    const onToggleFolder = vi.fn()
    renderExplorer({
      project,
      selectedPath: 'src/components',
      onToggleFolder,
    })

    const components = screen.getByRole('treeitem', { name: 'components' })
    components.focus()
    await user.keyboard('{ArrowRight}')
    expect(onToggleFolder).toHaveBeenCalledWith('src/components')

    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('treeitem', { name: 'src' })).toHaveFocus()
  })

  it('keeps create forms open for validation errors and closes them on success', async () => {
    const user = userEvent.setup()
    const project = structuredClone(createDefaultReactProject())
    const onCreateNode = vi
      .fn()
      .mockReturnValueOnce({ ok: false, code: 'extension' })
      .mockReturnValue({ ok: true, project })
    renderExplorer({ project, onCreateNode })

    await user.click(screen.getByRole('button', { name: 'Add file' }))
    const fileName = screen.getByRole('textbox', { name: 'Add file' })
    await user.type(fileName, 'README.md')
    await user.click(screen.getByRole('button', { name: 'Add file' }))

    expect(onCreateNode).toHaveBeenCalledWith('src', 'README.md', 'file')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Only .js, .jsx, and .css files are supported',
    )
    expect(fileName).toBeInTheDocument()

    await user.clear(fileName)
    await user.type(fileName, 'Widget.jsx')
    await user.click(screen.getByRole('button', { name: 'Add file' }))
    expect(onCreateNode).toHaveBeenLastCalledWith('src', 'Widget.jsx', 'file')
    expect(screen.queryByRole('textbox', { name: 'Add file' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add folder' }))
    const folderName = screen.getByRole('textbox', { name: 'Add folder' })
    await user.type(folderName, 'ui')
    await user.click(screen.getByRole('button', { name: 'Add folder' }))
    expect(onCreateNode).toHaveBeenLastCalledWith('src', 'ui', 'folder')
  })

  it('shows inline rename validation until the controlled operation succeeds', async () => {
    const user = userEvent.setup()
    const project = structuredClone(createDefaultReactProject())
    const onRenameNode = vi
      .fn()
      .mockReturnValueOnce({ ok: false, code: 'exists' })
      .mockReturnValue({ ok: true, project })
    renderExplorer({
      project,
      selectedPath: 'src/App.jsx',
      onRenameNode,
    })

    await user.click(screen.getByRole('button', { name: 'Rename' }))
    const nameInput = screen.getByRole('textbox', { name: 'Rename' })
    await user.clear(nameInput)
    await user.type(nameInput, 'styles.css')
    await user.click(screen.getByRole('button', { name: 'Rename' }))

    expect(onRenameNode).toHaveBeenCalledWith('src/App.jsx', 'styles.css')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'A file or folder with this name already exists',
    )

    await user.clear(nameInput)
    await user.type(nameInput, 'Application.jsx')
    await user.click(screen.getByRole('button', { name: 'Rename' }))
    expect(onRenameNode).toHaveBeenLastCalledWith(
      'src/App.jsx',
      'Application.jsx',
    )
    expect(screen.queryByRole('textbox', { name: 'Rename' })).not.toBeInTheDocument()
  })

  it('deletes only after localized confirmation', async () => {
    const user = userEvent.setup()
    const project = structuredClone(createDefaultReactProject())
    const onDeleteNode = vi.fn(() => ({ ok: true, project }))
    const confirm = vi.spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true)
    renderExplorer({
      project,
      selectedPath: 'src/App.jsx',
      onDeleteNode,
    })

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(confirm).toHaveBeenCalledWith('Delete “App.jsx”?')
    expect(onDeleteNode).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDeleteNode).toHaveBeenCalledWith('src/App.jsx')
  })
})
