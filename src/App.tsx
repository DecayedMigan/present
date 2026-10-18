import { useRef, useState } from 'react'
import { AudioPlayer } from './components/AudioPlayer'
import { ChapterPanel } from './components/ChapterPanel'
import { DiscSelector } from './components/DiscSelector'
import { Masthead } from './components/Masthead'
import { chapters } from './content/chapters'
import { usePresentationKeyboard } from './hooks/usePresentationKeyboard'
import { useReducedMotion } from './hooks/useReducedMotion'
import { SceneStage } from './scene/SceneStage'
import { SceneErrorBoundary } from './scene/SceneErrorBoundary'
import { usePresentationStore } from './store/presentationStore'

export function App() {
  const currentDiscIndex = usePresentationStore((state) => state.currentDiscIndex)
  const isAnimating = usePresentationStore((state) => state.isAnimating)
  const reducedMotion = useReducedMotion()
  const chapter = chapters[currentDiscIndex]
  const [isPlaying, setIsPlaying] = useState(false)
  const sceneAnchorRef = useRef<HTMLDivElement>(null)
  usePresentationKeyboard(reducedMotion)

  return (
    <div
      className={`app-shell${isAnimating ? ' is-swapping' : ''}`}
      style={{
        '--accent': chapter.accent,
        '--accent-soft': chapter.accentSoft,
      } as React.CSSProperties}
    >
      <div className="cover-backgrounds" aria-hidden="true">
        {chapters.map((item, index) => (
          <div
            key={item.id}
            className={`cover-background${index === currentDiscIndex ? ' is-visible' : ''}`}
            style={{ backgroundImage: `url("${item.artwork}")` }}
          />
        ))}
      </div>
      <div className="presentation-ui" inert={isAnimating} aria-hidden={isAnimating || undefined}>
        <Masthead />
        <main className="presentation-main">
          <ChapterPanel chapter={chapter} />
        </main>
      </div>
      <section className={`object-stage${isAnimating ? ' is-expanded' : ''}`} aria-label="当前唱片的三维展台">
        <SceneErrorBoundary>
          <SceneStage reducedMotion={reducedMotion} isPlaying={isPlaying} anchorRef={sceneAnchorRef} />
        </SceneErrorBoundary>
        <div className="player-sidebar">
          <div className="scene-anchor" ref={sceneAnchorRef} aria-hidden="true" />
          <AudioPlayer chapter={chapter} onPlayingChange={setIsPlaying} />
          <div className="sidebar-selector" inert={isAnimating} aria-hidden={isAnimating || undefined}>
            <DiscSelector reducedMotion={reducedMotion} />
          </div>
        </div>
      </section>
    </div>
  )
}
