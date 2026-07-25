import { describe, expect, it } from 'vitest'
import { detectLanguage, t } from './i18n.js'

describe('i18n', () => {
  it('detects Russian and falls back to English', () => {
    expect(detectLanguage('ru-RU')).toBe('ru')
    expect(detectLanguage('de-DE')).toBe('en')
  })

  it('interpolates translated variables', () => {
    expect(t('ru', 'diagnostic.undefinedName', { name: 'user' }))
      .toBe('РРјСЏ вЂњuserвЂќ РЅРµ РѕРїСЂРµРґРµР»РµРЅРѕ')
    expect(t('en', 'toolbar.run')).toBe('Run')
  })
})
