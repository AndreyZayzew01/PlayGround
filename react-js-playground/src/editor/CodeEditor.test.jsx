import { EditorView } from '@codemirror/view'
import { undo } from '@codemirror/commands'
import {
  completionStatus,
  selectedCompletion,
  startCompletion,
} from '@codemirror/autocomplete'
import { openLintPanel } from '@codemirror/lint'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CodeEditor } from './CodeEditor.jsx'
import { t } from '../i18n/i18n.js'

if (!Range.prototype.getClientRects) {
  Object.defineProperty(Range.prototype, 'getClientRects', { value: () => [] })
}

describe('CodeEditor', () => {
  const props = {
    language: 'html',
    interfaceLanguage: 'en',
    value: '<main />',
    onChange: vi.fn(),
    diagnostics: [],
    reveal: null,
    onDiagnosticsChange: vi.fn(),
    onFormat: vi.fn(),
    onRun: vi.fn(),
    onBlur: vi.fn(),
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('exposes an accessible editor label', () => {
    render(<CodeEditor {...props} />)

    expect(screen.getByLabelText('HTML code editor')).toBeInTheDocument()
  })

  it('runs the project with Ctrl+Enter instead of inserting a blank line', () => {
    const onChange = vi.fn()
    const onRun = vi.fn()
    render(
      <CodeEditor
        {...props}
        language="javascript"
        value="2 + 3"
        onChange={onChange}
        onRun={onRun}
      />,
    )

    fireEvent.keyDown(screen.getByLabelText('JAVASCRIPT code editor'), {
      key: 'Enter',
      code: 'Enter',
      ctrlKey: true,
    })

    expect(onRun).toHaveBeenCalledOnce()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('reconfigures theme without recreating the editor or losing state', () => {
    const { rerender } = render(
      <CodeEditor {...props} value="const n = 1" resolvedTheme="dark" />,
    )
    const editor = screen.getByLabelText('HTML code editor')
    const originalView = EditorView.findFromDOM(editor)
    const nextValue = 'const n = 1\nconst m = 2'

    expect(originalView.state.facet(EditorView.darkTheme)).toBe(true)

    act(() => {
      originalView.dispatch({
        changes: {
          from: originalView.state.doc.length,
          insert: '\nconst m = 2',
        },
        selection: { anchor: 5 },
      })
    })
    originalView.scrollDOM.scrollTop = 12

    rerender(
      <CodeEditor {...props} value={nextValue} resolvedTheme="light" />,
    )

    expect(EditorView.findFromDOM(editor)).toBe(originalView)
    expect(originalView.state.facet(EditorView.darkTheme)).toBe(false)
    expect(originalView.state.doc.toString()).toBe(nextValue)
    expect(originalView.state.selection.main.anchor).toBe(5)
    expect(originalView.scrollDOM.scrollTop).toBe(12)
    act(() => {
      undo(originalView)
    })
    expect(originalView.state.doc.toString()).toBe('const n = 1')
  })

  it('indents and unindents JavaScript with Tab and Shift+Tab', () => {
    render(
      <CodeEditor
        {...props}
        language="javascript"
        value="const value = 1"
      />,
    )
    const editor = screen.getByLabelText('JAVASCRIPT code editor')
    const view = EditorView.findFromDOM(editor)
    act(() => view.dispatch({ selection: { anchor: 0 } }))

    fireEvent.keyDown(editor, { key: 'Tab', code: 'Tab' })
    expect(view.state.doc.toString()).toBe('  const value = 1')

    fireEvent.keyDown(editor, { key: 'Tab', code: 'Tab', shiftKey: true })
    expect(view.state.doc.toString()).toBe('const value = 1')
  })

  it('captures Tab until Escape temporarily enables Tab focus mode', () => {
    render(<CodeEditor {...props} language="javascript" />)
    const editor = screen.getByLabelText('JAVASCRIPT code editor')
    const tabEvent = { key: 'Tab', code: 'Tab', keyCode: 9 }

    editor.focus()
    expect(fireEvent.keyDown(editor, tabEvent)).toBe(false)

    fireEvent.keyDown(editor, { key: 'Escape', code: 'Escape' })

    expect(fireEvent.keyDown(editor, tabEvent)).toBe(true)
  })

  it('closes active completion with Escape without enabling Tab focus mode', async () => {
    render(
      <CodeEditor
        {...props}
        language="javascript"
        value="console."
      />,
    )
    const editor = screen.getByLabelText('JAVASCRIPT code editor')
    const view = EditorView.findFromDOM(editor)
    act(() => startCompletion(view))

    await waitFor(() => {
      expect(completionStatus(view.state)).toBe('active')
    })

    fireEvent.keyDown(editor, { key: 'Escape', code: 'Escape' })

    await waitFor(() => {
      expect(completionStatus(view.state)).toBe(null)
    })

    expect(fireEvent.keyDown(editor, { key: 'Tab', code: 'Tab', keyCode: 9 })).toBe(false)
  })

  it('accepts an active JSX completion with Tab', async () => {
    const value = 'export default () => <inp'
    render(
      <CodeEditor
        {...props}
        language="jsx"
        value={value}
      />,
    )
    const editor = screen.getByLabelText('JSX code editor')
    const view = EditorView.findFromDOM(editor)
    editor.focus()
    act(() => {
      view.dispatch({ selection: { anchor: value.length } })
      startCompletion(view)
    })

    await waitFor(() => {
      expect(completionStatus(view.state)).toBe('active')
      expect(selectedCompletion(view.state)?.label).toBe('input')
      expect(document.querySelector('.cm-jsx-inline-completion'))
        .toHaveTextContent('ut />')
    })

    fireEvent.keyDown(editor, { key: 'Tab', code: 'Tab', keyCode: 9 })

    expect(view.state.doc.toString()).toBe('export default () => <input />')
  })

  it('reports the editor language when it loses focus', () => {
    const onBlur = vi.fn()
    render(<CodeEditor {...props} language="javascript" onBlur={onBlur} />)

    fireEvent.blur(screen.getByLabelText('JAVASCRIPT code editor'))

    expect(onBlur).toHaveBeenCalledWith('javascript')
  })

  it('routes parser diagnostics through the virtual source ID', async () => {
    const onDiagnosticsChange = vi.fn()
    render(
      <CodeEditor
        {...props}
        language="javascript"
        sourceId="src/App.jsx"
        ariaLabel="src/App.jsx code editor"
        value="const ="
        onDiagnosticsChange={onDiagnosticsChange}
      />,
    )

    await waitFor(() => {
      expect(onDiagnosticsChange).toHaveBeenCalledWith(
        'src/App.jsx',
        expect.arrayContaining([
          expect.objectContaining({ source: 'src/App.jsx' }),
        ]),
      )
    })
  })

  it('routes blur and format callbacks through the virtual source ID', () => {
    const onBlur = vi.fn()
    const onFormat = vi.fn()
    const { container } = render(
      <CodeEditor
        {...props}
        language="javascript"
        sourceId="src/App.jsx"
        ariaLabel="src/App.jsx code editor"
        onBlur={onBlur}
        onFormat={onFormat}
      />,
    )
    const editor = container.querySelector('[contenteditable="true"]')

    fireEvent.blur(editor)
    fireEvent.keyDown(editor, {
      key: 'F',
      code: 'KeyF',
      keyCode: 70,
      ctrlKey: true,
      shiftKey: true,
    })

    expect(onBlur).toHaveBeenCalledWith('src/App.jsx')
    expect(onFormat).toHaveBeenCalledWith('src/App.jsx')
  })

  it('uses the supplied label and reveals diagnostics from the virtual source ID', async () => {
    const { rerender } = render(
      <CodeEditor
        {...props}
        language="css"
        sourceId="src/App.jsx"
        ariaLabel="src/App.jsx code editor"
        value=".app {}"
      />,
    )

    const editor = screen.getByLabelText('src/App.jsx code editor')
    rerender(
      <CodeEditor
        {...props}
        language="css"
        sourceId="src/App.jsx"
        ariaLabel="src/App.jsx code editor"
        value=".app {}"
        reveal={{ source: 'src/App.jsx', from: 1, to: 4 }}
      />,
    )

    await waitFor(() => {
      expect(editor).toHaveFocus()
    })
  })

  it('filters lint diagnostics by the virtual source ID', async () => {
    render(
      <CodeEditor
        {...props}
        language="javascript"
        sourceId="src/App.jsx"
        value="const value = 1"
        diagnostics={[{
          source: 'src/App.jsx',
          severity: 'error',
          message: 'Example error',
          from: 0,
          to: 5,
        }]}
      />,
    )

    await waitFor(() => {
      expect(document.querySelector('.cm-lint-marker')).toBeInTheDocument()
    })
  })

  it('reports parser diagnostics with positioned source information', async () => {
    const onDiagnosticsChange = vi.fn()
    render(
      <CodeEditor
        {...props}
        language="javascript"
        value="const ="
        onDiagnosticsChange={onDiagnosticsChange}
      />,
    )

    await waitFor(() => {
      expect(onDiagnosticsChange).toHaveBeenCalledWith(
        'javascript',
        expect.arrayContaining([
          expect.objectContaining({
            source: 'javascript',
            severity: 'error',
            from: expect.any(Number),
            to: expect.any(Number),
          }),
        ]),
      )
    })
  })

  it('refreshes localized lint messages when the interface language changes', async () => {
    const diagnostic = {
      code: 'runtime.timeout',
      source: 'javascript',
      severity: 'error',
      message: 'Execution timed out',
      from: 0,
      to: 5,
    }
    const { rerender } = render(
      <CodeEditor
        {...props}
        language="javascript"
        interfaceLanguage="ru"
        value="while (true) {}"
        diagnostics={[diagnostic]}
      />,
    )
    const editor = screen.getByLabelText('JAVASCRIPT code editor')
    const view = EditorView.findFromDOM(editor)

    await waitFor(() => {
      expect(document.querySelector('.cm-lint-marker')).toBeInTheDocument()
    })
    act(() => {
      openLintPanel(view)
    })
    await waitFor(() => {
      expect(document.querySelector('.cm-diagnosticText'))
        .toHaveTextContent(t('ru', 'diagnostic.timeout'))
    })

    rerender(
      <CodeEditor
        {...props}
        language="javascript"
        interfaceLanguage="en"
        value="while (true) {}"
        diagnostics={[diagnostic]}
      />,
    )

    await waitFor(() => {
      expect(document.querySelector('.cm-diagnosticText'))
        .toHaveTextContent(t('en', 'diagnostic.timeout'))
    })
    expect(screen.getByLabelText('JAVASCRIPT code editor')).toBe(editor)
  })

  it('selects and centers a revealed diagnostic range', async () => {
    const scrollIntoView = vi.spyOn(EditorView, 'scrollIntoView')
    const { rerender } = render(
      <CodeEditor {...props} language="css" value=".card { color: red; }" />,
    )

    rerender(
      <CodeEditor
        {...props}
        language="css"
        value=".card { color: red; }"
        reveal={{ source: 'css', from: 8, to: 13 }}
      />,
    )

    await waitFor(() => {
      expect(scrollIntoView).toHaveBeenCalledWith(8, { y: 'center' })
      expect(screen.getByLabelText('CSS code editor')).toHaveFocus()
    })
  })

  it('keeps a positioned runtime marker while focusing its revealed range', async () => {
    const source = 'const user = missing'
    const diagnostic = {
      source: 'javascript',
      severity: 'error',
      message: 'ReferenceError: user is not defined',
      from: 6,
      to: 10,
    }
    const { rerender } = render(
      <CodeEditor
        {...props}
        language="javascript"
        value={source}
        diagnostics={[diagnostic]}
      />,
    )
    rerender(
      <CodeEditor
        {...props}
        language="javascript"
        value={source}
        diagnostics={[diagnostic]}
        reveal={{ source: 'javascript', from: 6, to: 10 }}
      />,
    )

    const editor = screen.getByLabelText('JAVASCRIPT code editor')
    const view = EditorView.findFromDOM(editor)
    await waitFor(() => {
      expect(document.querySelector('.cm-lint-marker')).toBeInTheDocument()
      expect(editor).toHaveFocus()
    })
    expect(view.state.selection.main).toMatchObject({ from: 6, to: 10 })
  })

  it.each([
    ['null offsets', { source: 'css', from: null, to: null }],
    ['unpositioned reveal', { source: 'css' }],
    ['negative offsets', { source: 'css', from: -1, to: 2 }],
    ['inverted offsets', { source: 'css', from: 8, to: 3 }],
    ['offsets beyond the document', { source: 'css', from: 3, to: 100 }],
  ])('ignores a reveal with %s', (_, reveal) => {
    const scrollIntoView = vi.spyOn(EditorView, 'scrollIntoView')
    render(
      <CodeEditor
        {...props}
        language="css"
        value=".card { color: red; }"
        reveal={reveal}
      />,
    )

    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it.each([
    ['null offsets', { from: null, to: null }],
    ['unpositioned diagnostics', {}],
    ['negative offsets', { from: -1, to: 2 }],
    ['inverted offsets', { from: 8, to: 3 }],
    ['offsets beyond the document', { from: 3, to: 100 }],
  ])('removes a lint marker for diagnostics with %s', async (_, range) => {
    const value = 'const value = 1'
    const validDiagnostic = {
      source: 'javascript',
      severity: 'error',
      message: 'Example error',
      from: 0,
      to: 5,
    }
    const { rerender } = render(
      <CodeEditor {...props} language="javascript" value={value} diagnostics={[validDiagnostic]} />,
    )

    await waitFor(() => {
      expect(document.querySelector('.cm-lint-marker')).toBeInTheDocument()
    })

    rerender(
      <CodeEditor
        {...props}
        language="javascript"
        value={value}
        diagnostics={[
          {
            source: 'javascript',
            severity: 'error',
            message: 'Example error',
            ...range,
          },
        ]}
      />,
    )

    await waitFor(() => {
      expect(document.querySelector('.cm-lint-marker')).not.toBeInTheDocument()
    })
  })
})
