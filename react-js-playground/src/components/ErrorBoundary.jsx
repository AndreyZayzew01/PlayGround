import { Component } from 'react'
import PropTypes from 'prop-types'
import { t } from '../i18n/i18n.js'

export class ErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  handleReload = () => {
    if (this.props.onReload) {
      this.props.onReload()
      return
    }
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const { language } = this.props
    return (
      <main className="error-boundary" role="alert">
        <div className="error-boundary__card">
          <span className="error-boundary__eyebrow">JS Playground</span>
          <h1>{t(language, 'errorBoundary.title')}</h1>
          <button type="button" onClick={this.handleReload}>
            {t(language, 'errorBoundary.reload')}
          </button>
        </div>
      </main>
    )
  }
}

ErrorBoundary.propTypes = {
  children: PropTypes.node.isRequired,
  language: PropTypes.oneOf(['ru', 'en']).isRequired,
  onReload: PropTypes.func,
}
