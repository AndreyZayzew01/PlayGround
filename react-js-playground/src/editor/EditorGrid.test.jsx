import { render, screen } from '@testing-library/react'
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
  it('renders all three desktop editor regions', () => {
    render(<EditorGrid {...props} />)

    expect(screen.getByRole('region', { name: 'HTML' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'CSS' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'JavaScript' })).toBeInTheDocument()
  })

  it('activates the selected editor tab', async () => {
    const user = userEvent.setup()
    const onActiveEditorChange = vi.fn()
    render(<EditorGrid {...props} onActiveEditorChange={onActiveEditorChange} />)

    await user.click(screen.getByRole('tab', { name: 'CSS' }))

    expect(onActiveEditorChange).toHaveBeenCalledWith('css')
  })

  it('links each editor tab to its region', () => {
    render(<EditorGrid {...props} />)

    expect(screen.getByRole('tab', { name: 'CSS' }))
      .toHaveAttribute('aria-controls', 'editor-panel-css')
    expect(screen.getByRole('region', { name: 'CSS' }))
      .toHaveAttribute('id', 'editor-panel-css')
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
