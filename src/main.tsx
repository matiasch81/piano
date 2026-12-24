import { createRoot } from 'react-dom/client'
import '@fontsource-variable/gabarito/wght.css'
import './style.css'
import { App } from './App'
import { autoConnectMidi } from './midi'
import { connectRemote } from './store'

createRoot(document.getElementById('root')!).render(<App />)
void autoConnectMidi()
void connectRemote()
