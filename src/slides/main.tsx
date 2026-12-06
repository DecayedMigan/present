import { createRoot } from 'react-dom/client'
import { SlideDeck } from './SlideDeck'
import './slides.css'

createRoot(document.getElementById('root')!).render(<SlideDeck />)
