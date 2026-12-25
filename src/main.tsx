import { createRoot } from 'react-dom/client'
import '@fontsource/dela-gothic-one/latin-400.css'
import '@fontsource-variable/figtree/index.css'
import './estilo.css'
import { App } from './App.tsx'

createRoot(document.getElementById('raiz')!).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => { /* certificado local não verificado: o app funciona sem o cache */ })
