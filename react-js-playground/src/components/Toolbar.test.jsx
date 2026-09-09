import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { t } from '../i18n/i18n.js'
import { Toolbar } from './Toolbar.jsx'

describe('Toolbar', () => {
  it('keeps modes, formatting, settings, and run in the header', async () => {
    const user = userEvent.setup()
    const onRun = vi.fn()
    const onFormatAll = vi.fn()
    const onReset = vi.fn()
    const onLanguageChange = vi.fn()
    const onAutoRunChange = vi.fn()
    const onAutoFormatChange = vi.fn()
    const onThemeModeChange = vi.fn()
    const onExport = vi.fn()
    const onImportFile = vi.fn()

    render(
      <Toolbar
        language="ru"
        workspaceMode="web"
        autoRun
        autoFormat={false}
        themeMode="system"
        saveStatus="saved"
        onRun={onRun}
        onFormatAll={onFormatAll}
        onReset={onReset}
        onLanguageChange={onLanguageChange}
        onAutoRunChange={onAutoRunChange}
        onAutoFormatChange={onAutoFormatChange}
        onThemeModeChange={onThemeModeChange}
        onExport={onExport}
        onImportFile={onImportFile}
        onWorkspaceModeChange={vi.fn()}
      />,
    )

    expect(screen.getByText(t('ru', 'toolbar.saved'))).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: t('ru', 'mode.web') }))
      .toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: t('ru', 'mode.react') }))
      .toHaveAttribute('aria-checked', 'false')
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.run') }))
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.formatAll') }))
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.settings') }))
    await user.selectOptions(screen.getByLabelText(t('ru', 'toolbar.language')), 'en')
    await user.selectOptions(screen.getByLabelText(t('ru', 'settings.theme')), 'dark')
    await user.click(screen.getByLabelText(t('ru', 'toolbar.autoRun')))
    await user.click(screen.getByLabelText(t('ru', 'toolbar.autoFormat')))
    const importedFile = new File(['zip'], 'project.zip', {
      type: 'application/zip',
    })
    await user.upload(document.querySelector('input[type="file"]'), importedFile)
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.settings') }))
    await user.click(screen.getByRole('button', { name: t('ru', 'export.downloadProject') }))
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.settings') }))
    await user.click(screen.getByRole('button', { name: t('ru', 'toolbar.reset') }))

    expect(onRun).toHaveBeenCalledOnce()
    expect(onFormatAll).toHaveBeenCalledOnce()
    expect(onReset).toHaveBeenCalledOnce()
    expect(onLanguageChange).toHaveBeenCalledWith('en')
    expect(onAutoRunChange).toHaveBeenCalledWith(false)
    expect(onAutoFormatChange).toHaveBeenCalledWith(true)
    expect(onThemeModeChange).toHaveBeenCalledWith('dark')
    expect(onExport).toHaveBeenCalledOnce()
    expect(onImportFile).toHaveBeenCalledWith(importedFile)
  })

  it('localizes the saving status in English', () => {
    render(
      <Toolbar
        language="en"
        workspaceMode="web"
        autoRun={false}
        autoFormat={false}
        themeMode="system"
        saveStatus="saving"
        onRun={vi.fn()}
        onFormatAll={vi.fn()}
        onReset={vi.fn()}
        onLanguageChange={vi.fn()}
        onAutoRunChange={vi.fn()}
        onAutoFormatChange={vi.fn()}
        onThemeModeChange={vi.fn()}
        onExport={vi.fn()}
        onImportFile={vi.fn()}
        onWorkspaceModeChange={vi.fn()}
      />,
    )

    expect(screen.getByText(t('en', 'toolbar.saving'))).toBeInTheDocument()
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
  })

  it('routes selected workspace modes through the controlled callback', async () => {
    const user = userEvent.setup()
    const onWorkspaceModeChange = vi.fn()
    const commonProps = {
      language: 'ru',
      autoRun: true,
      autoFormat: false,
      themeMode: 'system',
      saveStatus: 'saved',
      onRun: vi.fn(),
      onFormatAll: vi.fn(),
      onReset: vi.fn(),
      onLanguageChange: vi.fn(),
      onAutoRunChange: vi.fn(),
      onAutoFormatChange: vi.fn(),
      onThemeModeChange: vi.fn(),
      onExport: vi.fn(),
      onImportFile: vi.fn(),
      onWorkspaceModeChange,
    }
    const { rerender } = render(
      <Toolbar {...commonProps} workspaceMode="web" />,
    )

    const jsOnly = screen.getByRole('radio', { name: t('ru', 'mode.javascript') })
    expect(jsOnly).toHaveAttribute('aria-checked', 'false')
    await user.click(jsOnly)
    expect(onWorkspaceModeChange).toHaveBeenCalledWith('javascript')

    rerender(
      <Toolbar {...commonProps} workspaceMode="javascript" />,
    )

    expect(jsOnly).toHaveAttribute('aria-checked', 'true')
    const webMode = screen.getByRole('radio', { name: t('ru', 'mode.web') })
    await user.click(webMode)
    expect(onWorkspaceModeChange).toHaveBeenLastCalledWith('web')
  })
})
