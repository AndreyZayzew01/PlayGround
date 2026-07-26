import { EditorView } from '@codemirror/view'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CodeEditor, formatSource } from './CodeEditor.jsx'

if (!Range.prototype.getClientRects) {
  Object.defineProperty(Range.prototype, 'getClientRects', { value: () => [] })
}

describe('CodeEditor', () => {
  const props = {
    language: 'html',
    value: '<main />',
    onChange: vi.fn(),
    diagnostics: [],
    reveal: null,
    onDiagnosticsChange: vi.fn(),
    onFormat: vi.fn(),
    onRun: vi.fn(),
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('formats JavaScript with Prettier', async () => {
    await expect(formatSource('javascript', 'const x={a:1}'))
      .resolves.toContain('const x = { a: 1 }')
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
