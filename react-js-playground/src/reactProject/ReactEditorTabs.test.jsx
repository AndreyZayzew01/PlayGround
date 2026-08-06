import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createDefaultReactProject } from './defaultReactProject.js'
import { ReactEditorTabs } from './ReactEditorTabs.jsx'

describe('ReactEditorTabs', () => {
  it('selects one supported fallback when the active file is unsupported', () => {
    const project = structuredClone(createDefaultReactProject())
    project.files['src/README.md'] = { type: 'file', content: '# Notes' }
    project.openFiles = ['src/README.md', 'src/App.jsx']
    project.activeFile = 'src/README.md'
    render(
      <ReactEditorTabs
        language="en"
        project={project}
        onOpenFile={vi.fn()}
        onCloseFile={vi.fn()}
      />,
    )

    const app = screen.getByRole('tab', { name: 'src/App.jsx' })
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    expect(app).toHaveAttribute('aria-selected', 'true')
    expect(app).toHaveAttribute('tabindex', '0')
  })

  it('activates tabs and closes them without deleting files', async () => {
    const user = userEvent.setup()
    const project = structuredClone(createDefaultReactProject())
    const onOpenFile = vi.fn()
    const onCloseFile = vi.fn(() => ({ ok: true, project }))
    render(
      <ReactEditorTabs
        language="en"
        project={project}
        onOpenFile={onOpenFile}
        onCloseFile={onCloseFile}
      />,
    )

    const counter = screen.getByRole('tab', {
      name: 'src/components/Counter.jsx',
    })
    const app = screen.getByRole('tab', { name: 'src/App.jsx' })
    expect(counter).toHaveAttribute('aria-selected', 'true')
    expect(counter).toHaveAttribute('tabindex', '0')
    expect(app).toHaveAttribute('aria-selected', 'false')

    await user.click(app)
    expect(onOpenFile).toHaveBeenCalledWith('src/App.jsx')

    await user.click(screen.getByRole('button', { name: 'Close App.jsx' }))
    expect(onCloseFile).toHaveBeenCalledWith('src/App.jsx')
    expect(project.files['src/App.jsx']).toBeDefined()
  })

  it('supports automatic tab activation with arrow, Home, and End keys', async () => {
    const user = userEvent.setup()
    const project = structuredClone(createDefaultReactProject())
    project.openFiles.push('src/styles.css')
    project.activeFile = 'src/App.jsx'
    const onOpenFile = vi.fn()
    render(
      <ReactEditorTabs
        language="en"
        project={project}
        onOpenFile={onOpenFile}
        onCloseFile={vi.fn()}
      />,
    )

    const app = screen.getByRole('tab', { name: 'src/App.jsx' })
    app.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'src/styles.css' })).toHaveFocus()
    expect(onOpenFile).toHaveBeenLastCalledWith('src/styles.css')

    await user.keyboard('{ArrowLeft}')
    expect(app).toHaveFocus()
    await user.keyboard('{Home}')
    expect(
      screen.getByRole('tab', { name: 'src/components/Counter.jsx' }),
    ).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'src/styles.css' })).toHaveFocus()
  })

  it('shows the localized empty editor when no supported open files remain', () => {
    const project = structuredClone(createDefaultReactProject())
    project.files['src/README.md'] = { type: 'file', content: '# Notes' }
    project.openFiles = ['src/README.md']
    project.activeFile = 'src/README.md'
    render(
      <ReactEditorTabs
        language="en"
        project={project}
        onOpenFile={vi.fn()}
        onCloseFile={vi.fn()}
      />,
    )

    expect(screen.getByRole('status')).toHaveTextContent(
      'Open a supported file to start editing',
    )
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })
})
