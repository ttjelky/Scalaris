import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/dm-sans'
import './styles/tokens.css'
import './styles/base.css'
import App from './App.jsx'
import { initPreferences } from './lib/preferences'

// тема й «менше анімації» — до першого кадру, щоб сторінка не блимала світлою
initPreferences()

// Service worker: push-сповіщення й офлайн-сторінка (public/sw.js).
// Реєструємо після завантаження, щоб не гальмувати перший показ.
if ('serviceWorker' in navigator && import.meta.env.MODE !== 'test') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)