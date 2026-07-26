import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ErrorBoundary } from './components/ErrorBoundary.jsx'
import { detectLanguage } from './i18n/i18n.js'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary language={detectLanguage(navigator.language)}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

