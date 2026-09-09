import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { t } from '../i18n/i18n.js'

export function SettingsPopover({
  language,
  autoRun,
  autoFormat,
  themeMode,
  onLanguageChange,
  onAutoRunChange,
  onAutoFormatChange,
  onThemeModeChange,
  onExport,
  onImportFile,
  onReset,
}) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  const panelRef = useRef(null)
  const fileInputRef = useRef(null)
  const panelId = useId()

  const closePopover = useCallback(() => {
    setOpen(false)
    triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return undefined

    function handleKeyDown(event) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      closePopover()
    }

    function handleOutsideClick(event) {
      if (
        panelRef.current?.contains(event.target) ||
        triggerRef.current?.contains(event.target)
      ) {
        return
      }
      closePopover()
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('click', handleOutsideClick)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('click', handleOutsideClick)
    }
  }, [closePopover, open])

  function handleReset() {
    onReset()
    closePopover()
  }

  function handleExport() {
    onExport()
    closePopover()
  }

  function handleImportChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    onImportFile(file)
    closePopover()
  }

  return (
    <div className="settings-popover">
      <button
        ref={triggerRef}
        className="settings-popover__trigger"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          if (open) closePopover()
          else setOpen(true)
        }}
      >
        {t(language, 'toolbar.settings')}
      </button>

      {open && (
        <div
          id={panelId}
          ref={panelRef}
          className="settings-popover__panel"
          role="dialog"
          aria-label={t(language, 'settings.title')}
        >
          <h2>{t(language, 'settings.title')}</h2>

          <label>
            {t(language, 'toolbar.language')}
            <select
              value={language}
              onChange={(event) => onLanguageChange(event.target.value)}
            >
              <option value="ru">{t(language, 'language.ru')}</option>
              <option value="en">{t(language, 'language.en')}</option>
            </select>
          </label>

          <label>
            {t(language, 'settings.theme')}
            <select
              value={themeMode}
              onChange={(event) => onThemeModeChange(event.target.value)}
            >
              <option value="system">{t(language, 'theme.system')}</option>
              <option value="light">{t(language, 'theme.light')}</option>
              <option value="dark">{t(language, 'theme.dark')}</option>
            </select>
          </label>

          <label>
            <input
              type="checkbox"
              checked={autoRun}
              onChange={(event) => onAutoRunChange(event.target.checked)}
            />
            {t(language, 'toolbar.autoRun')}
          </label>

          <label>
            <input
              type="checkbox"
              checked={autoFormat}
              onChange={(event) => onAutoFormatChange(event.target.checked)}
            />
            {t(language, 'toolbar.autoFormat')}
          </label>

          <button type="button" onClick={handleExport}>
            {t(language, 'export.downloadProject')}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={handleImportChange}
          />
          <button type="button" onClick={() => fileInputRef.current?.click()}>
            {t(language, 'import.uploadProject')}
          </button>

          <button type="button" onClick={handleReset}>
            {t(language, 'toolbar.reset')}
          </button>
        </div>
      )}
    </div>
  )
}
