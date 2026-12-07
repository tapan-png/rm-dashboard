import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import App from './App.tsx'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider>
      <App />
      {/* Light mode only (see CLAUDE.md), so don't follow the OS theme. */}
      <Toaster theme="light" position="bottom-right" />
    </TooltipProvider>
  </StrictMode>,
)
