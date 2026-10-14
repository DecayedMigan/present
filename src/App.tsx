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
  const reducedMotion = useReducedMotion()
  const chapter = chapters[currentDiscIndex]
  usePresentationKeyboard(reducedMotion)

  return (
    <div
      className="app-shell"
      style={{
        '--accent': chapter.accent,
        '--accent-soft': chapter.accentSoft,
      } as React.CSSProperties}
    >
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <Masthead />
      <main className="presentation-main">
        <ChapterPanel chapter={chapter} />
        <section className="object-stage" aria-label="当前唱片的三维展台">
          <p className="object-index" aria-hidden="true">OBJECT / 0{currentDiscIndex + 1}</p>
          <SceneErrorBoundary>
            <SceneStage reducedMotion={reducedMotion} />
          </SceneErrorBoundary>
          <div className="object-caption" aria-hidden="true">
            <span>12 CM</span><span>COMPACT DISC</span><span>STEREO</span>
          </div>
        </section>
      </main>
      <DiscSelector reducedMotion={reducedMotion} />
      <p className="webgl-note">三维场景为视觉增强；全部内容与控制均保留在页面中。</p>
    </div>
  )
}
