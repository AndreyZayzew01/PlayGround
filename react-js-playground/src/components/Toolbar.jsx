import { t } from '../i18n/i18n.js'

export function Toolbar({
  language,
  autoRun,
  autoFormat,
  saveStatus,
  onRun,
  onFormatAll,
  onReset,
  onLanguageChange,
  onAutoRunChange,
  onAutoFormatChange,
}) {
  return (
    <div className="app-toolbar">
      <span aria-live="polite">{t(language, `toolbar.${saveStatus}`)}</span>

      <label>
        {t(language, 'toolbar.language')}
        <select
          value={language}
          onChange={(event) => onLanguageChange(event.target.value)}
        >
          <option value="ru">Русский</option>
          <option value="en">English</option>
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

      <button type="button" onClick={onFormatAll}>
        {t(language, 'toolbar.formatAll')}
      </button>
      <button type="button" onClick={onReset}>
        {t(language, 'toolbar.reset')}
      </button>
      <button type="button" onClick={onRun}>
        {t(language, 'toolbar.run')}
      </button>
    </div>
  )
}
