import { describe, expect, it } from 'vitest'
import { detectLanguage, t } from './i18n.js'

describe('i18n', () => {
  it('detects Russian and falls back to English', () => {
    expect(detectLanguage('ru-RU')).toBe('ru')
    expect(detectLanguage('de-DE')).toBe('en')
  })

  it('returns genuine Russian text and interpolates typographic quotes', () => {
    expect(t('ru', 'diagnostic.undefinedName', { name: 'user' }))
      .toBe('Имя “user” не определено')
    expect(t('ru', 'toolbar.run')).toBe('Запустить')
    expect(t('ru', 'preview.close')).toBe('Закрыть')
  })

  it('uses correct English typography', () => {
    expect(t('en', 'toolbar.saving')).toBe('Saving…')
    expect(t('en', 'diagnostic.undefinedName', { name: 'user' }))
      .toBe('Name “user” is not defined')
    expect(t('en', 'preview.close')).toBe('Close')
  })
})
