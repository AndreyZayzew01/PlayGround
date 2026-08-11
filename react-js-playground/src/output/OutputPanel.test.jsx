import userEvent from '@testing-library/user-event'
import { render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { t } from '../i18n/i18n.js'
import { OutputPanel } from './OutputPanel.jsx'

const diagnostic = {
  id: 'javascript|referenceerror: user is not defined|4|2',
  severity: 'error',
  source: 'javascript',
  explanation: 'Имя “user” не определено',
  message: 'ReferenceError: user is not defined',
  line: 4,
  column: 2,
  count: 3,
}

describe('OutputPanel', () => {
  it('automatically opens the errors tab when a new diagnostic appears', async () => {
    const props = {
      language: 'en',
      groupLabel: 'Output',
      logs: [],
      result: null,
      onOpenDiagnostic: vi.fn(),
    }
    const view = render(
      <OutputPanel {...props} diagnostics={[]} errorActivationKey={null} />,
    )

    expect(screen.getByRole('tab', { name: 'Console' }))
      .toHaveAttribute('aria-selected', 'true')
    view.rerender(
      <OutputPanel
        {...props}
        diagnostics={[diagnostic]}
        errorActivationKey={diagnostic.id}
      />,
    )

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Errors/ }))
        .toHaveAttribute('aria-selected', 'true')
    })
  })

  it('does not interrupt the console for diagnostics without an activation request', async () => {
    const props = {
      language: 'en',
      groupLabel: 'Output',
      logs: [],
      result: null,
      onOpenDiagnostic: vi.fn(),
    }
    const view = render(<OutputPanel {...props} diagnostics={[]} />)

    view.rerender(<OutputPanel {...props} diagnostics={[diagnostic]} />)

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Console' }))
        .toHaveAttribute('aria-selected', 'true')
    })
  })

  it('opens a diagnostic and shows its explanation, original error, and repeat count', async () => {
    const user = userEvent.setup()
    const onOpenDiagnostic = vi.fn()
    render(
      <OutputPanel
        language="ru"
        groupLabel="Вывод"
        logs={[]}
        diagnostics={[diagnostic]}
        result={null}
        onOpenDiagnostic={onOpenDiagnostic}
      />,
    )

    await user.click(screen.getByRole('tab', {
      name: new RegExp(t('ru', 'output.errors')),
    }))
    await user.click(screen.getByRole('button', { name: /Имя “user”/ }))

    expect(screen.getByText('×3')).toBeInTheDocument()
    expect(screen.getByText('ReferenceError: user is not defined')).toBeInTheDocument()
    expect(onOpenDiagnostic).toHaveBeenCalledWith(diagnostic)
  })

  it('preserves console order and repeated entries', () => {
    render(
      <OutputPanel
        language="en"
        groupLabel="Output"
        logs={[
          { level: 'log', args: ['same'] },
          { level: 'warn', args: ['middle', { value: 2 }] },
          { level: 'log', args: ['same'] },
        ]}
        diagnostics={[]}
        result={null}
        onOpenDiagnostic={vi.fn()}
      />,
    )

    const panel = screen.getByRole('tabpanel', { name: 'Console' })
    expect(within(panel).getAllByRole('listitem').map((item) => item.textContent))
      .toEqual(['same', 'middle {"value":2}', 'same'])
  })

  it('uses accessible tabs and serializes ordinary results', async () => {
    const user = userEvent.setup()
    render(
      <OutputPanel
        language="en"
        groupLabel="Output"
        logs={[]}
        diagnostics={[]}
        result={{ total: 5 }}
        onOpenDiagnostic={vi.fn()}
      />,
    )

    expect(screen.getByRole('tab', { name: 'Console' }))
      .toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Result' }))

    expect(screen.getByRole('tab', { name: 'Result' }))
      .toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'Result' }))
      .toHaveTextContent('"total": 5')
  })

  it.each([
    ['primitive bigint', 123n, '123n'],
    ['nested bigint', { amount: 123n }, '"amount": 123n'],
    ['NaN', Number.NaN, 'NaN'],
    ['Infinity', Number.POSITIVE_INFINITY, 'Infinity'],
    ['negative Infinity', Number.NEGATIVE_INFINITY, '-Infinity'],
  ])('formats %s without losing its value', async (_label, result, expected) => {
    const user = userEvent.setup()
    render(
      <OutputPanel
        language="en"
        groupLabel="Output"
        logs={[]}
        diagnostics={[]}
        result={result}
        onOpenDiagnostic={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('tab', { name: 'Result' }))

    expect(screen.getByRole('tabpanel', { name: 'Result' }))
      .toHaveTextContent(expected)
  })

  it('moves, focuses, and activates tabs with the full tab keyboard pattern', async () => {
    const user = userEvent.setup()
    render(
      <OutputPanel
        language="en"
        groupLabel="Output"
        logs={[]}
        diagnostics={[]}
        result={null}
        onOpenDiagnostic={vi.fn()}
      />,
    )
    const consoleTab = screen.getByRole('tab', { name: 'Console' })
    const errorsTab = screen.getByRole('tab', { name: 'Errors' })
    const resultTab = screen.getByRole('tab', { name: 'Result' })

    consoleTab.focus()
    await user.keyboard('{ArrowLeft}')
    expect(resultTab).toHaveFocus()
    expect(resultTab).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{Home}')
    expect(consoleTab).toHaveFocus()
    expect(consoleTab).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{End}')
    expect(resultTab).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(consoleTab).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    expect(errorsTab).toHaveFocus()
    expect(errorsTab).toHaveAttribute('aria-selected', 'true')
    expect(consoleTab).toHaveAttribute('tabindex', '-1')
    expect(errorsTab).toHaveAttribute('tabindex', '0')
  })

  it('wraps keyboard navigation across only visible tabs', async () => {
    const user = userEvent.setup()
    render(
      <OutputPanel
        language="en"
        groupLabel="Output"
        logs={[]}
        diagnostics={[]}
        result={{ hidden: true }}
        visibleTabs={['console', 'errors']}
        onOpenDiagnostic={vi.fn()}
      />,
    )

    const consoleTab = screen.getByRole('tab', { name: 'Console' })
    const errorsTab = screen.getByRole('tab', { name: 'Errors' })
    expect(screen.queryByRole('tab', { name: 'Result' })).not.toBeInTheDocument()

    consoleTab.focus()
    await user.keyboard('{ArrowLeft}')
    expect(errorsTab).toHaveFocus()
    expect(errorsTab).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{ArrowRight}')
    expect(consoleTab).toHaveFocus()
    expect(consoleTab).toHaveAttribute('aria-selected', 'true')
  })

  it('repairs an active tab when that tab is removed', async () => {
    const user = userEvent.setup()
    const props = {
      language: 'en',
      groupLabel: 'Output',
      logs: [],
      diagnostics: [],
      result: { total: 5 },
      onOpenDiagnostic: vi.fn(),
    }
    const { rerender } = render(<OutputPanel {...props} />)

    await user.click(screen.getByRole('tab', { name: 'Result' }))
    rerender(<OutputPanel {...props} visibleTabs={['console', 'errors']} />)

    expect(screen.getByRole('tab', { name: 'Console' }))
      .toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'Console' })).toBeInTheDocument()
  })

  it('uses the provided localized output group label', () => {
    render(
      <OutputPanel
        language="ru"
        groupLabel="Вывод"
        logs={[]}
        diagnostics={[]}
        result={null}
        onOpenDiagnostic={vi.fn()}
      />,
    )

    expect(screen.getByRole('tablist', { name: 'Вывод' }))
      .toBeInTheDocument()
  })
})
