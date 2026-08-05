import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { EditorGrid } from './EditorGrid.jsx'

const props = {
  project: { html: '', css: '', javascript: '', language: 'en' },
  workspaceMode: 'web',
  diagnostics: [],
  reveal: null,
  activeEditor: 'html',
  onActiveEditorChange: vi.fn(),
  onCodeChange: vi.fn(),
  onDiagnosticsChange: vi.fn(),
  onFormat: vi.fn(),
  onRun: vi.fn(),
  onEditorBlur: vi.fn(),
  editorWidths: [33.3, 33.3, 33.4],
  onEditorWidthsChange: vi.fn(),
  labels: {
    html: 'HTML',
    css: 'CSS',
    javascript: 'JavaScript',
    format: 'Format source',
    group: 'Editors',
    resizeEditors: [
      'Resize HTML and JavaScript',
      'Resize JavaScript and CSS',
    ],
    errors: {
      html: 'HTML errors',
      css: 'CSS errors',
      javascript: 'JavaScript errors',
    },
  },
}

describe('EditorGrid', () => {
  it('renders only a full-width JavaScript region in JavaScript mode', () => {
    const view = render(
      <EditorGrid
        {...props}
        workspaceMode="javascript"
        activeEditor="javascript"
      />,
    )

    expect(screen.getByRole('region', { name: 'JavaScript' }))
      .toBeInTheDocument()
    expect(screen.getByLabelText('JAVASCRIPT code editor')).toBeInTheDocument()
    expect(screen.queryByRole('tabpanel', { name: 'HTML' }))
      .not.toBeInTheDocument()
    expect(screen.queryByRole('tabpanel', { name: 'CSS' }))
      .not.toBeInTheDocument()
    expect(screen.queryByRole('tablist', { name: 'Editors' }))
      .not.toBeInTheDocument()
    expect(screen.queryByRole('separator')).not.toBeInTheDocument()
    expect(view.container.querySelector('.editor-grid'))
      .toHaveClass('editor-grid--javascript')
  })

  it('renders all three accessible desktop tab panels', () => {
    render(<EditorGrid {...props} />)

    expect(screen.getByRole('tabpanel', { name: 'HTML' })).toBeInTheDocument()
    expect(screen.getByRole('tabpanel', { name: 'CSS' })).toBeInTheDocument()
    expect(screen.getByRole('tabpanel', { name: 'JavaScript' })).toBeInTheDocument()
  })

  it('renders editors in HTML, JavaScript, CSS order', () => {
    render(<EditorGrid {...props} />)

    expect(screen.getAllByRole('tabpanel').map((panel) =>
      panel.getAttribute('data-language')))
      .toEqual(['html', 'javascript', 'css'])
  })

  it('renders two localized vertical resize handles', () => {
    const view = render(<EditorGrid {...props} />)
    const handles = screen.getAllByRole('separator')
    const panels = view.container.querySelector('.editor-grid__panels')

    expect(handles).toHaveLength(2)
    expect(handles[0]).toHaveAccessibleName('Resize HTML and JavaScript')
    expect(handles[1]).toHaveAccessibleName('Resize JavaScript and CSS')
    expect(panels).toHaveStyle({
      '--panel-columns':
        'minmax(240px, 33.3fr) 12px minmax(240px, 33.4fr) 12px minmax(240px, 33.3fr)',
    })
  })

  it('changes only neighboring editors and resets the whole row', () => {
    const onEditorWidthsChange = vi.fn()
    const view = render(
      <EditorGrid
        {...props}
        editorWidths={[20, 30, 50]}
        onEditorWidthsChange={onEditorWidthsChange}
      />,
    )
    const panels = view.container.querySelector('.editor-grid__panels')
    vi.spyOn(panels, 'getBoundingClientRect').mockReturnValue({
      bottom: 400,
      height: 300,
      left: 0,
      right: 1224,
      top: 100,
      width: 1224,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    })
    const handles = screen.getAllByRole('separator')

    fireEvent.keyDown(handles[0], { key: 'ArrowRight' })
    expect(onEditorWidthsChange)
      .toHaveBeenLastCalledWith([21, 30, 49])

    fireEvent.keyDown(handles[1], { key: 'ArrowLeft', shiftKey: true })
    expect(onEditorWidthsChange)
      .toHaveBeenLastCalledWith([20, 35, 45])

    fireEvent.doubleClick(handles[0])
    expect(onEditorWidthsChange)
      .toHaveBeenLastCalledWith([33.3, 33.3, 33.4])
  })

  it('activates the selected editor tab', async () => {
    const user = userEvent.setup()
    const onActiveEditorChange = vi.fn()
    render(<EditorGrid {...props} onActiveEditorChange={onActiveEditorChange} />)

    await user.click(screen.getByRole('tab', { name: 'CSS' }))

    expect(onActiveEditorChange).toHaveBeenCalledWith('css')
  })

  it('reports the language of the editor that loses focus', () => {
    const onEditorBlur = vi.fn()
    render(<EditorGrid {...props} onEditorBlur={onEditorBlur} />)

    fireEvent.blur(screen.getByLabelText('JAVASCRIPT code editor'))

    expect(onEditorBlur).toHaveBeenCalledWith('javascript')
  })

  it('does not throw when an editor loses focus without a blur callback', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    try {
      render(<EditorGrid {...props} onEditorBlur={undefined} />)
      fireEvent.blur(screen.getByLabelText('JAVASCRIPT code editor'))

      expect(consoleError).not.toHaveBeenCalled()
    } finally {
      consoleError.mockRestore()
    }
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
    const javascript = screen.getByRole('tab', { name: 'JavaScript' })
    const css = screen.getByRole('tab', { name: 'CSS' })

    expect(html).toHaveAttribute('tabindex', '0')
    expect(css).toHaveAttribute('tabindex', '-1')
    expect(javascript).toHaveAttribute('tabindex', '-1')

    html.focus()
    fireEvent.keyDown(html, { key: 'ArrowRight' })
    expect(onActiveEditorChange).toHaveBeenLastCalledWith('javascript')
    expect(javascript).toHaveFocus()

    fireEvent.keyDown(javascript, { key: 'End' })
    expect(onActiveEditorChange).toHaveBeenLastCalledWith('css')
    expect(css).toHaveFocus()

    fireEvent.keyDown(css, { key: 'Home' })
    expect(onActiveEditorChange).toHaveBeenLastCalledWith('html')
    expect(html).toHaveFocus()

    fireEvent.keyDown(html, { key: 'ArrowLeft' })
    expect(onActiveEditorChange).toHaveBeenLastCalledWith('css')
    expect(css).toHaveFocus()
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
