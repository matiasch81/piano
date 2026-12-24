import { createRoot } from 'react-dom/client'
import '@fontsource-variable/gabarito/wght.css'
import './style.css'
import { App } from './App'
import { autoConnectMidi } from './midi'
import { connectRemote } from './store'

createRoot(document.getElementById('root')!).render(<App />)
void autoConnectMidi()
void connectRemote()

// Al volver a la app se fija si hay una versión nueva. Si la hay, sw-update.js recarga la página.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {})
})
