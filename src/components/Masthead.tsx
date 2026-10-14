import { Maximize2 } from 'lucide-react'
import { toggleFullscreen } from '../hooks/usePresentationKeyboard'

export function Masthead() {
  return (
    <header className="masthead">
      <a className="brand" href="#story" aria-label="留声之间首页">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
        <span>留声之间</span>
      </a>
      <p className="exhibition-label">A LISTENING EXHIBITION · 2026</p>
      <button className="icon-button" type="button" onClick={() => void toggleFullscreen()} aria-label="全屏演示">
        <Maximize2 size={16} strokeWidth={1.5} />
        <span>全屏</span>
      </button>
    </header>
  )
}
