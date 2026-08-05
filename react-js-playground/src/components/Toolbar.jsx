import { t } from '../i18n/i18n.js'
import {
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_WEB,
} from '../project/workspaceMode.js'

export function Toolbar({
  language,
  workspaceMode,
  autoRun,
  autoFormat,
  saveStatus,
  onRun,
  onFormatAll,
  onReset,
  onLanguageChange,
  onAutoRunChange,
  onAutoFormatChange,
  onWorkspaceModeChange,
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

      <button
        type="button"
        aria-pressed={workspaceMode === WORKSPACE_MODE_JAVASCRIPT}
        onClick={() => onWorkspaceModeChange(
          workspaceMode === WORKSPACE_MODE_JAVASCRIPT
            ? WORKSPACE_MODE_WEB
            : WORKSPACE_MODE_JAVASCRIPT,
        )}
      >
        {t(
          language,
          workspaceMode === WORKSPACE_MODE_JAVASCRIPT
            ? 'toolbar.webMode'
            : 'toolbar.javascriptMode',
        )}
      </button>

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
