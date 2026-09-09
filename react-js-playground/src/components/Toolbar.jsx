import { t } from '../i18n/i18n.js'
import {
  WORKSPACE_MODE_JAVASCRIPT,
  WORKSPACE_MODE_REACT,
  WORKSPACE_MODE_WEB,
} from '../project/workspaceMode.js'
import { ModeSwitcher } from './ModeSwitcher.jsx'
import { SettingsPopover } from './SettingsPopover.jsx'

export function Toolbar({
  language,
  workspaceMode,
  autoRun,
  autoFormat,
  themeMode,
  saveStatus,
  onRun,
  onFormatAll,
  onReset,
  onLanguageChange,
  onAutoRunChange,
  onAutoFormatChange,
  onThemeModeChange,
  onExport,
  onImportFile,
  onWorkspaceModeChange,
}) {
  return (
    <div className="app-toolbar">
      <span aria-live="polite">{t(language, `toolbar.${saveStatus}`)}</span>

      <ModeSwitcher
        language={language}
        value={workspaceMode}
        options={[
          WORKSPACE_MODE_WEB,
          WORKSPACE_MODE_JAVASCRIPT,
          WORKSPACE_MODE_REACT,
        ]}
        onChange={onWorkspaceModeChange}
      />

      <button type="button" onClick={onFormatAll}>
        {t(language, 'toolbar.formatAll')}
      </button>
      <SettingsPopover
        language={language}
        autoRun={autoRun}
        autoFormat={autoFormat}
        themeMode={themeMode}
        onLanguageChange={onLanguageChange}
        onAutoRunChange={onAutoRunChange}
        onAutoFormatChange={onAutoFormatChange}
        onThemeModeChange={onThemeModeChange}
        onExport={onExport}
        onImportFile={onImportFile}
        onReset={onReset}
      />
      <button className="app-toolbar__run" type="button" onClick={onRun}>
        {t(language, 'toolbar.run')}
      </button>
    </div>
  )
}
