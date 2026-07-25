import userEvent from '@testing-library/user-event'
import { render, screen, within } from '@testing-library/react'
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
  it('opens a diagnostic and shows its explanation, original error, and repeat count', async () => {
    const user = userEvent.setup()
    const onOpenDiagnostic = vi.fn()
    render(
      <OutputPanel
        language="ru"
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

  it('uses accessible tabs and serializes the result', async () => {
    const user = userEvent.setup()
    render(
      <OutputPanel
        language="en"
        logs={[]}
        diagnostics={[]}
        result={{ total: 5 }}
        onOpenDiagnostic={vi.fn()}
      />,
    )

    expect(screen.getByRole('tab', { name: 'Console' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Result' }))

    expect(screen.getByRole('tab', { name: 'Result' })).toHaveAttribute('aria-selected', 'true')
    expect(JSON.parse(screen.getByRole('tabpanel', { name: 'Result' }).textContent))
      .toEqual({ total: 5 })
  })
})
