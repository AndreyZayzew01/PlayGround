import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { t } from '../i18n/i18n.js'
import { ErrorBoundary } from './ErrorBoundary.jsx'

function Broken() {
  throw new Error('boom')
}

it('shows a localized recoverable fallback', async () => {
  const user = userEvent.setup()
  const reload = vi.fn()
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

  render(
    <ErrorBoundary language="ru" onReload={reload}>
      <Broken />
    </ErrorBoundary>,
  )

  expect(screen.getByRole('alert')).toHaveTextContent(
    t('ru', 'errorBoundary.title'),
  )
  await user.click(screen.getByRole('button', {
    name: t('ru', 'errorBoundary.reload'),
  }))
  expect(reload).toHaveBeenCalledOnce()

  consoleError.mockRestore()
})

it('renders children while the workspace is healthy', () => {
  render(
    <ErrorBoundary language="en">
      <p>Workspace ready</p>
    </ErrorBoundary>,
  )

  expect(screen.getByText('Workspace ready')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
