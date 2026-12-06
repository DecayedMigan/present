import { Maximize2 } from 'lucide-react'
import { toggleFullscreen } from '../hooks/usePresentationKeyboard'

export function Masthead() {
  return (
    <header className="masthead">
      <a className="brand" href="#story" aria-label="留声之间首页">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
        <span>留声之间</span>
      </a>
      <nav className="masthead-links" aria-label="专题与工作台">
        <a className="sampler-link" href="./slides/">课堂演示 →</a>
        <a className="sampler-link" href="./sample/">打开采样工作台 →</a>
      </nav>
      <button className="icon-button" type="button" onClick={() => void toggleFullscreen()} aria-label="全屏演示">
        <Maximize2 size={16} strokeWidth={1.5} />
      </button>
    </header>
  )
}
