import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { t } from '../i18n/i18n.js'
import { Toolbar } from './Toolbar.jsx'

describe('Toolbar', () => {
  it('routes run, formatting, reset, language, and autorun controls', async () => {
    const user = userEvent.setup()
    const onRun = vi.fn()
    const onFormatAll = vi.fn()
    const onReset = vi.fn()
    const onLanguageChange = vi.fn()
    const onAutoRunChange = vi.fn()

    render(
      <Toolbar
        language="ru"
        autoRun
        saveStatus="saved"
        onRun={onRun}
        onFormatAll={onFormatAll}
        onReset={onReset}
        onLanguageChange={onLanguageChange}
        onAutoRunChange={onAutoRunChange}
      />,
    )

    expect(screen.getByText(t('ru', 'toolbar.saved'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.run') }))
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.formatAll') }))
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.reset') }))
    await user.selectOptions(screen.getByLabelText(t('ru', 'toolbar.language')), 'en')
    await user.click(screen.getByLabelText(t('ru', 'toolbar.autoRun')))

    expect(onRun).toHaveBeenCalledOnce()
    expect(onFormatAll).toHaveBeenCalledOnce()
    expect(onReset).toHaveBeenCalledOnce()
    expect(onLanguageChange).toHaveBeenCalledWith('en')
    expect(onAutoRunChange).toHaveBeenCalledWith(false)
  })

  it('localizes the saving status in English', () => {
    render(
      <Toolbar
        language="en"
        autoRun={false}
        saveStatus="saving"
        onRun={vi.fn()}
        onFormatAll={vi.fn()}
        onReset={vi.fn()}
        onLanguageChange={vi.fn()}
        onAutoRunChange={vi.fn()}
      />,
    )

    expect(screen.getByText(t('en', 'toolbar.saving'))).toBeInTheDocument()
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
  })
})
