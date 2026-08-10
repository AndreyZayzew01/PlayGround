import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { t } from '../i18n/i18n.js'
import { SettingsPopover } from './SettingsPopover.jsx'

function renderSettings(overrides = {}) {
  const props = {
    language: 'en',
    autoRun: true,
    autoFormat: false,
    themeMode: 'system',
    onLanguageChange: vi.fn(),
    onAutoRunChange: vi.fn(),
    onAutoFormatChange: vi.fn(),
    onThemeModeChange: vi.fn(),
    onExport: vi.fn(),
    onImportFile: vi.fn(),
    onReset: vi.fn(),
    ...overrides,
  }
  render(<SettingsPopover {...props} />)
  return props
}

describe('SettingsPopover', () => {
  it('opens localized settings and routes every controlled callback', async () => {
    const user = userEvent.setup()
    const props = renderSettings()

    await user.click(screen.getByRole('button', {
      name: t('en', 'toolbar.settings'),
    }))

    const dialog = screen.getByRole('dialog', {
      name: t('en', 'settings.title'),
    })
    expect(dialog).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(t('en', 'toolbar.language')), 'ru')
    await user.selectOptions(screen.getByLabelText(t('en', 'settings.theme')), 'dark')
    await user.click(screen.getByLabelText(t('en', 'toolbar.autoRun')))
    await user.click(screen.getByLabelText(t('en', 'toolbar.autoFormat')))
    await user.click(screen.getByRole('button', { name: t('en', 'toolbar.reset') }))

    expect(props.onLanguageChange).toHaveBeenCalledWith('ru')
    expect(props.onThemeModeChange).toHaveBeenCalledWith('dark')
    expect(props.onAutoRunChange).toHaveBeenCalledWith(false)
    expect(props.onAutoFormatChange).toHaveBeenCalledWith(true)
    expect(props.onReset).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', {
      name: t('en', 'toolbar.settings'),
    })).toHaveFocus()
  })

  it('closes with Escape or an outside click and restores focus to its trigger', async () => {
    const user = userEvent.setup()
    renderSettings({ language: 'ru' })
    const settingsButton = screen.getByRole('button', {
      name: t('ru', 'toolbar.settings'),
    })

    await user.click(settingsButton)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(settingsButton).toHaveFocus()

    await user.click(settingsButton)
    await user.click(document.body)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(settingsButton).toHaveFocus()
  })

  it('exports the current project and closes the popover', async () => {
    const user = userEvent.setup()
    const props = renderSettings({ language: 'ru' })
    const settingsButton = screen.getByRole('button', {
      name: t('ru', 'toolbar.settings'),
    })

    await user.click(settingsButton)
    await user.click(screen.getByRole('button', {
      name: t('ru', 'export.downloadProject'),
    }))

    expect(props.onExport).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(settingsButton).toHaveFocus()
  })

  it('accepts a ZIP file for import and closes the popover', async () => {
    const user = userEvent.setup()
    const props = renderSettings({ language: 'ru' })
    const settingsButton = screen.getByRole('button', {
      name: t('ru', 'toolbar.settings'),
    })
    await user.click(settingsButton)
    const input = document.querySelector('input[type="file"]')
    const file = new File(['zip'], 'project.zip', { type: 'application/zip' })

    expect(screen.getByRole('button', {
      name: t('ru', 'import.uploadProject'),
    })).toBeInTheDocument()
    expect(input).toHaveAttribute('accept', '.zip,application/zip')
    await user.upload(input, file)

    expect(props.onImportFile).toHaveBeenCalledWith(file)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(settingsButton).toHaveFocus()
  })
})
