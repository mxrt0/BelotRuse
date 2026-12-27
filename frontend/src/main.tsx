import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import AppErrorBoundary from './components/ui/AppErrorBoundary.tsx'
import { startMonitoring } from './services/monitoring.ts'
import { listenForInstall } from './services/install.ts'
import { keepFocusInDialogs } from './services/dialogFocus.ts'
import { openChosenLanguage } from './services/i18n.ts'

// Leaving for the other language's page: nothing to draw here.
if (!openChosenLanguage()) {
  listenForInstall()
  keepFocusInDialogs()
  void startMonitoring()

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </StrictMode>
  )
}
