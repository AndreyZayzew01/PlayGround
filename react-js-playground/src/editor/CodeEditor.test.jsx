import { EditorView } from '@codemirror/view'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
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

  it('formats JavaScript with Prettier', async () => {
    await expect(formatSource('javascript', 'const x={a:1}'))
      .resolves.toContain('const x = { a: 1 }')
  })

  it('exposes an accessible editor label', () => {
    render(<CodeEditor {...props} />)

    expect(screen.getByLabelText('HTML code editor')).toBeInTheDocument()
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
    })
    scrollIntoView.mockRestore()
  })
})
