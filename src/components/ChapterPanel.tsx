import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { Chapter } from '../content/chapters'
import { usePresentationStore } from '../store/presentationStore'

interface ChapterPanelProps {
  chapter: Chapter
}

export function ChapterPanel({ chapter }: ChapterPanelProps) {
  const currentSectionIndex = usePresentationStore((state) => state.currentSectionIndex)
  const selectSection = usePresentationStore((state) => state.selectSection)
  const stepSection = usePresentationStore((state) => state.stepSection)
  const section = chapter.sections[currentSectionIndex]

  return (
    <article className="chapter-panel" id="story" aria-live="polite">
      <div className="chapter-heading">
        <p className="catalogue">{chapter.catalogue}</p>
        <h1>{chapter.title}</h1>
        <p className="chapter-subtitle">{chapter.subtitle}</p>
        <div className="chapter-meta">
          <span>{chapter.artist}</span><span>{chapter.year}</span>
        </div>
      </div>

      <div className={`section-copy section-${section.layout}`} key={`${chapter.id}-${section.id}`}>
        <div className="section-rule">
          <span>{section.indexLabel}</span>
          <span>{section.kicker}</span>
        </div>
        <h2>{section.title}</h2>
        <p className="section-body">{section.body}</p>
        {section.quote && <blockquote>{section.quote}</blockquote>}
        {section.detail && <p className="section-detail">{section.detail}</p>}
      </div>

      <nav className="section-nav" aria-label={`${chapter.title}章节导航`}>
        <button type="button" className="round-button" onClick={() => stepSection(-1)} aria-label="上一节">
          <ArrowLeft size={17} />
        </button>
        <div className="section-dots">
          {chapter.sections.map((item, index) => (
            <button
              type="button"
              key={item.id}
              className={index === currentSectionIndex ? 'section-dot active' : 'section-dot'}
              onClick={() => selectSection(index)}
              aria-label={`前往第 ${index + 1} 节：${item.title}`}
              aria-current={index === currentSectionIndex ? 'step' : undefined}
            >
              <span>{String(index + 1).padStart(2, '0')}</span>
            </button>
          ))}
        </div>
        <button type="button" className="round-button" onClick={() => stepSection(1)} aria-label="下一节">
          <ArrowRight size={17} />
        </button>
      </nav>
    </article>
  )
}
