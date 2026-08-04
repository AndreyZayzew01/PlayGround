import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { t } from '../i18n/i18n.js'
import { Toolbar } from './Toolbar.jsx'

describe('Toolbar', () => {
  it('routes run, formatting, reset, language, autorun, and auto-format controls', async () => {
    const user = userEvent.setup()
    const onRun = vi.fn()
    const onFormatAll = vi.fn()
    const onReset = vi.fn()
    const onLanguageChange = vi.fn()
    const onAutoRunChange = vi.fn()
    const onAutoFormatChange = vi.fn()

    render(
      <Toolbar
        language="ru"
        autoRun
        autoFormat={false}
        saveStatus="saved"
        onRun={onRun}
        onFormatAll={onFormatAll}
        onReset={onReset}
        onLanguageChange={onLanguageChange}
        onAutoRunChange={onAutoRunChange}
        onAutoFormatChange={onAutoFormatChange}
      />,
    )

    expect(screen.getByText(t('ru', 'toolbar.saved'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.run') }))
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.formatAll') }))
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.reset') }))
    await user.selectOptions(screen.getByLabelText(t('ru', 'toolbar.language')), 'en')
    await user.click(screen.getByLabelText(t('ru', 'toolbar.autoRun')))
    await user.click(screen.getByLabelText(t('ru', 'toolbar.autoFormat')))

    expect(onRun).toHaveBeenCalledOnce()
    expect(onFormatAll).toHaveBeenCalledOnce()
    expect(onReset).toHaveBeenCalledOnce()
    expect(onLanguageChange).toHaveBeenCalledWith('en')
    expect(onAutoRunChange).toHaveBeenCalledWith(false)
    expect(onAutoFormatChange).toHaveBeenCalledWith(true)
  })

  it('localizes the saving status in English', () => {
    render(
      <Toolbar
        language="en"
        autoRun={false}
        autoFormat={false}
        saveStatus="saving"
        onRun={vi.fn()}
        onFormatAll={vi.fn()}
        onReset={vi.fn()}
        onLanguageChange={vi.fn()}
        onAutoRunChange={vi.fn()}
        onAutoFormatChange={vi.fn()}
      />,
    )

    expect(screen.getByText(t('en', 'toolbar.saving'))).toBeInTheDocument()
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
  })
})
