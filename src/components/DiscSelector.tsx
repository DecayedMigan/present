import { chapters } from '../content/chapters'
import { usePresentationStore } from '../store/presentationStore'

interface DiscSelectorProps {
  reducedMotion: boolean
}

export function DiscSelector({ reducedMotion }: DiscSelectorProps) {
  const currentDiscIndex = usePresentationStore((state) => state.currentDiscIndex)
  const pendingDiscIndex = usePresentationStore((state) => state.pendingDiscIndex)
  const isAnimating = usePresentationStore((state) => state.isAnimating)
  const requestDisc = usePresentationStore((state) => state.requestDisc)

  return (
    <nav className="disc-selector" aria-label="唱片选择">
      <p className="selector-title">COLLECTION <span>03 DISCS</span></p>
      <div className="disc-options">
        {chapters.map((chapter, index) => {
          const active = index === currentDiscIndex
          const pending = index === pendingDiscIndex
          return (
            <button
              type="button"
              key={chapter.id}
              className={`disc-option${active ? ' active' : ''}${pending ? ' pending' : ''}`}
              onClick={() => requestDisc(index, reducedMotion)}
              disabled={isAnimating || active}
              aria-label={`选择${chapter.title}，${chapter.artist}`}
              aria-current={active ? 'true' : undefined}
            >
              <span className="disc-thumbnail" style={{ '--disc-accent': chapter.accent } as React.CSSProperties}>
                <img src={chapter.artwork} alt="" />
              </span>
              <span className="disc-option-copy">
                <b>{chapter.title}</b>
                <small>{chapter.artist} · {chapter.year}</small>
              </span>
              <span className="disc-number">0{index + 1}</span>
            </button>
          )
        })}
      </div>
      <div className="keyboard-legend" aria-hidden="true">
        <span><kbd>←</kbd><kbd>→</kbd> 篇章</span>
        <span><kbd>↑</kbd><kbd>↓</kbd> 换碟</span>
        <span><kbd>F</kbd> 全屏</span>
      </div>
    </nav>
  )
}
