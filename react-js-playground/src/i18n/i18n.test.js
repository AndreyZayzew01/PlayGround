import { describe, expect, it } from 'vitest'
import { detectLanguage, t } from './i18n.js'

describe('i18n', () => {
  it('localizes header, settings, and future React workspace labels', () => {
    expect(t('ru', 'toolbar.workspaceMode')).toBe('Режим рабочей области')
    expect(t('en', 'toolbar.workspaceMode')).toBe('Workspace mode')
    expect(t('ru', 'mode.web')).toBe('Веб')
    expect(t('en', 'mode.javascript')).toBe('JS')
    expect(t('ru', 'mode.react')).toBe('React')
    expect(t('en', 'toolbar.settings')).toBe('Settings')
    expect(t('ru', 'settings.title')).toBe('Настройки')
    expect(t('ru', 'settings.theme')).toBe('Тема')
    expect(t('ru', 'export.downloadProject')).toBe('Скачать проект')
    expect(t('ru', 'theme.system')).toBe('Системная')
    expect(t('ru', 'theme.light')).toBe('Светлая')
    expect(t('ru', 'theme.dark')).toBe('Тёмная')
    expect(t('en', 'settings.theme')).toBe('Theme')
    expect(t('en', 'export.downloadProject')).toBe('Download project')
    expect(t('en', 'theme.system')).toBe('System')
    expect(t('en', 'theme.light')).toBe('Light')
    expect(t('en', 'theme.dark')).toBe('Dark')
    expect(t('en', 'files.title')).toBe('Files')
    expect(t('ru', 'files.addFile')).toBe('Добавить файл')
    expect(t('en', 'reactError.missingImport')).toBe('Import not found')
    expect(t('ru', 'reactError.runner')).toBe('Не удалось запустить React-проект')
    expect(t('en', 'runner.loading')).toBe('Loading React compiler…')
    expect(t('ru', 'runner.ready')).toBe('React-проект готов к запуску')
  })

  it('localizes workspace mode controls', () => {
    expect(t('ru', 'toolbar.javascriptMode')).toBe('Только JS')
    expect(t('ru', 'toolbar.webMode')).toBe('HTML + CSS + JS')
    expect(t('en', 'toolbar.javascriptMode')).toBe('JS only')
    expect(t('en', 'toolbar.webMode')).toBe('HTML + CSS + JS')
  })

  it('detects Russian and falls back to English', () => {
    expect(detectLanguage('ru-RU')).toBe('ru')
    expect(detectLanguage('de-DE')).toBe('en')
  })

  it('returns genuine Russian text and interpolates typographic quotes', () => {
    expect(t('ru', 'diagnostic.undefinedName', { name: 'user' }))
      .toBe('Имя “user” не определено')
    expect(t('ru', 'toolbar.run')).toBe('Запустить')
    expect(t('ru', 'preview.close')).toBe('Закрыть')
    expect(t('ru', 'editor.group')).toBe('Редакторы')
    expect(t('ru', 'editor.errors', { language: 'CSS' })).toBe('Ошибки в CSS')
    expect(t('ru', 'output.group')).toBe('Вывод')
  })

  it('uses correct English typography', () => {
    expect(t('en', 'toolbar.saving')).toBe('Saving…')
    expect(t('en', 'diagnostic.undefinedName', { name: 'user' }))
      .toBe('Name “user” is not defined')
    expect(t('en', 'preview.close')).toBe('Close')
    expect(t('en', 'editor.group')).toBe('Editors')
    expect(t('en', 'editor.errors', { language: 'CSS' })).toBe('CSS errors')
    expect(t('en', 'output.group')).toBe('Output')
    expect(t('en', 'toolbar.autoFormat')).toBe('Auto-format')
  })

  it('localizes the auto-format control', () => {
    expect(t('ru', 'toolbar.autoFormat')).toBe('Автоформатирование')
  })

  it('localizes editor resize handles', () => {
    expect(t('ru', 'layout.resizeHtmlJavaScript'))
      .toBe('Изменить ширину HTML и JavaScript')
    expect(t('ru', 'layout.resizeJavaScriptCss'))
      .toBe('Изменить ширину JavaScript и CSS')
    expect(t('en', 'layout.resizeHtmlJavaScript'))
      .toBe('Resize HTML and JavaScript')
    expect(t('en', 'layout.resizeJavaScriptCss'))
      .toBe('Resize JavaScript and CSS')
    expect(t('ru', 'layout.resizePreviewOutput'))
      .toBe('Изменить ширину предпросмотра и вывода')
    expect(t('en', 'layout.resizePreviewOutput'))
      .toBe('Resize preview and output')
  })
})
