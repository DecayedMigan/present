import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Maximize2 } from 'lucide-react'
import { toggleFullscreen } from '../hooks/usePresentationKeyboard'
import { ComparisonSlide, ConclusionSlide, HipHopIntroSlide, LocalizationSlide, MeaningSlide, SamplingSlide, TitleSlide } from './SlideContent'

const slides = [
  { id: 'cover', title: 'From Old Records to New Stories', view: TitleSlide },
  { id: 'intro', title: 'Hip-Hop and Sampling', view: HipHopIntroSlide },
  { id: 'sampling', title: 'The Art of Sampling', view: SamplingSlide },
  { id: 'comparison', title: 'Sampling Transforms Cultural Meaning', view: ComparisonSlide },
  { id: 'demo', title: 'Become the Producer', view: null },
  { id: 'localization', title: 'Global Sounds, Local Stories', view: LocalizationSlide },
  { id: 'meaning', title: 'Same Melody, Different Meaning', view: MeaningSlide },
  { id: 'conclusion', title: 'The Past Is a Creative Resource', view: ConclusionSlide },
]
const steps = ['Listen', 'Chop', 'Transform', 'Rearrange', 'Perform']
const demo = slides.findIndex(({ id }) => id === 'demo')
const demoSeconds = 120

function fromHash() {
  const match = /^#slide-([1-9]\d*)$/.exec(location.hash)
  const index = match ? Number(match[1]) - 1 : 0
  return index < slides.length ? index : 0
}

export function SlideDeck() {
  const [slide, setSlide] = useState(fromHash)
  const [openedDemo, setOpenedDemo] = useState(() => fromHash() === demo)
  const [readyAt, setReadyAt] = useState<number | null>(null)
  const [remaining, setRemaining] = useState(demoSeconds)
  const [frameError, setFrameError] = useState(false)
  const [frameVersion, setFrameVersion] = useState(0)
  const [step, setStep] = useState(0)
  const frame = useRef<HTMLIFrameElement>(null)
  const panel = useRef<HTMLElement>(null)
  const atDemo = slide === demo
  const { id, view: View } = slides[slide]
  const send = useCallback((type: string, step?: number) => {
    frame.current?.contentWindow?.postMessage({ type, step }, location.origin)
  }, [])

  const goTo = useCallback((next: number) => {
    if (next < 0 || next >= slides.length || next === slide) return
    if (slide === demo) send('slides:pause')
    if (next === demo) setOpenedDemo(true)
    setSlide(next)
  }, [send, slide])

  useEffect(() => {
    history.replaceState(history.state, '', `#slide-${slide + 1}`)
    panel.current?.scrollTo(0, 0)
  }, [slide])

  useEffect(() => {
    const onHashChange = () => goTo(fromHash())
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof HTMLElement && event.target.closest('input,select,textarea,[contenteditable]'))) return
      const destinations: Record<string, number> = {
        ArrowRight: slide + 1, PageDown: slide + 1,
        ArrowLeft: slide - 1, PageUp: slide - 1,
        Home: 0, End: slides.length - 1,
      }
      if (event.key in destinations) {
        event.preventDefault()
        goTo(destinations[event.key])
      }
    }
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [goTo, slide])

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'sampler:presentation-ready') {
        setFrameError(false)
        setReadyAt(start => start ?? Date.now())
      }
      if (event.data?.type === 'sampler:presentation-error') setFrameError(true)
      if (atDemo && event.data?.type === 'sampler:presentation-turn') {
        const direction = event.data.direction
        if (direction === -1 || direction === 1) goTo(demo + direction)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [atDemo, goTo])

  useEffect(() => {
    if (readyAt === null) return
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((readyAt + demoSeconds * 1000 - Date.now()) / 1000))
      setRemaining(seconds)
      if (seconds === 0) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [readyAt])

  useEffect(() => {
    if (!openedDemo || readyAt !== null) return
    const timeout = window.setTimeout(() => setFrameError(true), 30000)
    return () => window.clearTimeout(timeout)
  }, [frameVersion, openedDemo, readyAt])

  const count = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`
  const label = (value: number) => String(value + 1).padStart(2, '0')

  return (
    <div className={`deck deck-${id}`}>
      <header className="deck-header">
        <a className="deck-brand" href="../" aria-label="留声之间, the record exhibition">
          <span aria-hidden="true" /><b>留声之间</b>
        </a>
        <button className="deck-icon" aria-label="Toggle fullscreen" onClick={() => void toggleFullscreen().catch(() => undefined)}>
          <Maximize2 size={17} strokeWidth={1.5} />
        </button>
      </header>

      <main className="deck-stage" ref={panel} aria-labelledby="slide-title">
        {View && <article className="slide-content" key={slide}><View /></article>}
        {atDemo && (
          <div className="demo-heading">
            <div className="slide-heading">
              <h1 id="slide-title">Become the Producer</h1>
              <p>Transform an existing recording into your own beat.</p>
            </div>
            <ol className="demo-steps" aria-label="Demonstration steps">
              {steps.map((name, i) => (
                <li key={name}>
                  <button type="button" aria-current={step === i ? 'step' : undefined} disabled={readyAt === null || frameError}
                    onClick={() => { setStep(i); send('slides:step', i) }}>{name}</button>
                </li>
              ))}
            </ol>
          </div>
        )}
        {openedDemo && (
          <iframe
            key={frameVersion}
            className="workstation"
            title="Interactive sampling workstation"
            src="../sample/?view=slides"
            hidden={!atDemo}
            ref={frame}
            onError={() => setFrameError(true)}
            allow="autoplay; fullscreen"
          />
        )}
        {atDemo && frameError && (
          <button className="frame-retry" onClick={() => { setFrameError(false); setFrameVersion(value => value + 1) }}>
            Reload workstation
          </button>
        )}
      </main>

      <footer className="deck-footer">
        <div className="deck-controls">
          <button className="deck-icon" type="button" onClick={() => goTo(slide - 1)} disabled={slide === 0} aria-label="Previous slide"><ArrowLeft size={19} /></button>
          <nav className="slide-nav" aria-label="Slides">
            {slides.map(({ id, title }, i) => (
              <button type="button" aria-label={`Slide ${i + 1}: ${title}`} aria-current={slide === i ? 'page' : undefined}
                key={id} onClick={() => goTo(i)}><span /></button>
            ))}
          </nav>
          <button className="deck-icon" type="button" onClick={() => goTo(slide + 1)} disabled={slide === slides.length - 1} aria-label="Next slide"><ArrowRight size={19} /></button>
        </div>
        <div className="deck-status">
          {atDemo && readyAt !== null && remaining > 0 && <span className="demo-timer" role="timer" aria-label="Suggested demo time remaining">{count}</span>}
          <div className="slide-count" aria-label={`Slide ${slide + 1} of ${slides.length}`}>
            <b>{label(slide)}</b><span>/</span>{label(slides.length - 1)}
          </div>
        </div>
      </footer>
    </div>
  )
}
