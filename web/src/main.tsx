import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AuthProvider } from '@/store/auth'
import { ToastHost } from '@/components/ui'
import './index.css'

const container = document.getElementById('root')
if (!container) throw new Error('No se encontró #root')

createRoot(container).render(
  <StrictMode>
    <AuthProvider>
      <App />
      <ToastHost />
    </AuthProvider>
  </StrictMode>,
)
