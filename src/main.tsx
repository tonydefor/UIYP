import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GlossaryProvider } from './components/GlossaryContext.tsx'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GlossaryProvider>
      <App />
    </GlossaryProvider>
  </StrictMode>,
)
