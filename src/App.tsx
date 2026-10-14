import { useState } from 'react'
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
  usePresentationKeyboard(reducedMotion)

  return (
    <div
      className={`app-shell${isAnimating ? ' is-swapping' : ''}`}
      style={{
        '--accent': chapter.accent,
        '--accent-soft': chapter.accentSoft,
        '--cover-image': `url("${chapter.artwork}")`,
      } as React.CSSProperties}
    >
      <div className="cover-background" aria-hidden="true" />
      <div className="presentation-ui" inert={isAnimating} aria-hidden={isAnimating || undefined}>
        <Masthead />
        <main className="presentation-main">
          <ChapterPanel chapter={chapter} />
        </main>
        <DiscSelector reducedMotion={reducedMotion} />
      </div>
      <section className={`object-stage${isAnimating ? ' is-expanded' : ''}`} aria-label="当前唱片的三维展台">
        <SceneErrorBoundary>
          <SceneStage reducedMotion={reducedMotion} isPlaying={isPlaying} />
        </SceneErrorBoundary>
        <AudioPlayer chapter={chapter} onPlayingChange={setIsPlaying} />
      </section>
    </div>
  )
}
