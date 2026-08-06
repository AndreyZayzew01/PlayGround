import { useRef } from 'react'
import { t } from '../i18n/i18n.js'

export function ModeSwitcher({ language, value, options, onChange }) {
  const optionRefs = useRef([])

  function selectOption(index) {
    const nextValue = options[index]
    if (!nextValue) return
    onChange(nextValue)
    optionRefs.current[index]?.focus()
  }

  function handleKeyDown(event, index) {
    let nextIndex = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % options.length
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + options.length) % options.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = options.length - 1
    }

    if (nextIndex === null) return
    event.preventDefault()
    selectOption(nextIndex)
  }

  return (
    <div
      className="mode-switcher"
      role="radiogroup"
      aria-label={t(language, 'toolbar.workspaceMode')}
    >
      {options.map((option, index) => (
        <button
          key={option}
          ref={(element) => {
            optionRefs.current[index] = element
          }}
          className="mode-switcher__option"
          type="button"
          role="radio"
          aria-checked={option === value}
          tabIndex={option === value ? 0 : -1}
          onClick={() => onChange(option)}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          {t(language, `mode.${option}`)}
        </button>
      ))}
    </div>
  )
}
