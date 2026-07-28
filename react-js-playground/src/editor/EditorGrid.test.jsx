import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { EditorGrid } from './EditorGrid.jsx'

const props = {
  project: { html: '', css: '', javascript: '', language: 'en' },
  diagnostics: [],
  reveal: null,
  activeEditor: 'html',
  onActiveEditorChange: vi.fn(),
  onCodeChange: vi.fn(),
  onDiagnosticsChange: vi.fn(),
  onFormat: vi.fn(),
  onRun: vi.fn(),
  labels: {
    html: 'HTML',
    css: 'CSS',
    javascript: 'JavaScript',
    format: 'Format source',
    group: 'Editors',
    errors: {
      html: 'HTML errors',
      css: 'CSS errors',
      javascript: 'JavaScript errors',
    },
  },
}

describe('EditorGrid', () => {
  it('renders all three accessible desktop tab panels', () => {
    render(<EditorGrid {...props} />)

    expect(screen.getByRole('tabpanel', { name: 'HTML' })).toBeInTheDocument()
    expect(screen.getByRole('tabpanel', { name: 'CSS' })).toBeInTheDocument()
    expect(screen.getByRole('tabpanel', { name: 'JavaScript' })).toBeInTheDocument()
  })

  it('activates the selected editor tab', async () => {
    const user = userEvent.setup()
    const onActiveEditorChange = vi.fn()
    render(<EditorGrid {...props} onActiveEditorChange={onActiveEditorChange} />)

    await user.click(screen.getByRole('tab', { name: 'CSS' }))

    expect(onActiveEditorChange).toHaveBeenCalledWith('css')
  })

  it('links each editor tab and panel in both directions', () => {
    render(<EditorGrid {...props} />)

    expect(screen.getByRole('tab', { name: 'CSS' }))
      .toHaveAttribute('id', 'editor-tab-css')
    expect(screen.getByRole('tab', { name: 'CSS' }))
      .toHaveAttribute('aria-controls', 'editor-panel-css')
    expect(screen.getByRole('tabpanel', { name: 'CSS' }))
      .toHaveAttribute('id', 'editor-panel-css')
    expect(screen.getByRole('tabpanel', { name: 'CSS' }))
      .toHaveAttribute('aria-labelledby', 'editor-tab-css')
  })

  it('uses roving tab stops and keyboard selection with wraparound', () => {
    const onActiveEditorChange = vi.fn()
    render(<EditorGrid {...props} onActiveEditorChange={onActiveEditorChange} />)
    const html = screen.getByRole('tab', { name: 'HTML' })
    const css = screen.getByRole('tab', { name: 'CSS' })
    const javascript = screen.getByRole('tab', { name: 'JavaScript' })

    expect(html).toHaveAttribute('tabindex', '0')
    expect(css).toHaveAttribute('tabindex', '-1')
    expect(javascript).toHaveAttribute('tabindex', '-1')

    html.focus()
    fireEvent.keyDown(html, { key: 'ArrowRight' })
    expect(onActiveEditorChange).toHaveBeenLastCalledWith('css')
    expect(css).toHaveFocus()

    fireEvent.keyDown(css, { key: 'End' })
    expect(onActiveEditorChange).toHaveBeenLastCalledWith('javascript')
    expect(javascript).toHaveFocus()

    fireEvent.keyDown(javascript, { key: 'Home' })
    expect(onActiveEditorChange).toHaveBeenLastCalledWith('html')
    expect(html).toHaveFocus()

    fireEvent.keyDown(html, { key: 'ArrowLeft' })
    expect(onActiveEditorChange).toHaveBeenLastCalledWith('javascript')
    expect(javascript).toHaveFocus()
  })

  it('counts only errors for each editor', () => {
    render(
      <EditorGrid
        {...props}
        diagnostics={[
          { source: 'css', severity: 'error', message: 'Invalid property' },
          { source: 'css', severity: 'warning', message: 'Deprecated value' },
        ]}
      />,
    )

    expect(screen.getByLabelText('CSS errors')).toHaveTextContent('1')
  })

  it('uses the shared localized format label', () => {
    render(
      <EditorGrid
        {...props}
        labels={{ ...props.labels, format: 'Форматировать' }}
      />,
    )

    expect(screen.getAllByRole('button', { name: 'Форматировать' }))
      .toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Format' }))
      .not.toBeInTheDocument()
  })

  it('uses localized editor group and error-count labels', () => {
    render(
      <EditorGrid
        {...props}
        labels={{
          ...props.labels,
          group: 'Редакторы',
          errors: {
            html: 'Ошибки в HTML',
            css: 'Ошибки в CSS',
            javascript: 'Ошибки в JavaScript',
          },
        }}
      />,
    )

    expect(screen.getByRole('tablist', { name: 'Редакторы' }))
      .toBeInTheDocument()
    expect(screen.getByLabelText('Ошибки в CSS')).toHaveTextContent('0')
  })
})
