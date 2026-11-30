import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { supabaseSetupError } from './supabaseClient.js'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {supabaseSetupError ? (
      <main>
        <h1>Data Science Wiki</h1>
        <p role="alert">{supabaseSetupError}</p>
      </main>
    ) : <App />}
  </StrictMode>,
)
