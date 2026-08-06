import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { t } from '../i18n/i18n.js'
import { ModeSwitcher } from './ModeSwitcher.jsx'

const options = ['web', 'javascript', 'react']

describe('ModeSwitcher', () => {
  it('uses radio semantics and changes the controlled mode with arrow keys', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(
      <ModeSwitcher
        language="en"
        value="web"
        options={options}
        onChange={onChange}
      />,
    )

    const group = screen.getByRole('radiogroup', {
      name: t('en', 'toolbar.workspaceMode'),
    })
    const web = screen.getByRole('radio', { name: t('en', 'mode.web') })
    const javascript = screen.getByRole('radio', {
      name: t('en', 'mode.javascript'),
    })
    const react = screen.getByRole('radio', { name: t('en', 'mode.react') })

    expect(group).toBeInTheDocument()
    expect(web).toHaveAttribute('aria-checked', 'true')
    expect(web).toHaveAttribute('tabindex', '0')
    expect(javascript).toHaveAttribute('aria-checked', 'false')
    expect(javascript).toHaveAttribute('tabindex', '-1')
    expect(react).toHaveAttribute('aria-checked', 'false')

    web.focus()
    await user.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenCalledWith('javascript')
    expect(javascript).toHaveFocus()

    rerender(
      <ModeSwitcher
        language="en"
        value="javascript"
        options={options}
        onChange={onChange}
      />,
    )

    expect(javascript).toHaveAttribute('aria-checked', 'true')
  })

  it('selects the first and last mode with Home and End', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <ModeSwitcher
        language="ru"
        value="javascript"
        options={options}
        onChange={onChange}
      />,
    )

    const javascript = screen.getByRole('radio', {
      name: t('ru', 'mode.javascript'),
    })
    javascript.focus()
    await user.keyboard('{Home}')
    await user.keyboard('{End}')

    expect(onChange).toHaveBeenNthCalledWith(1, 'web')
    expect(onChange).toHaveBeenNthCalledWith(2, 'react')
  })
})
