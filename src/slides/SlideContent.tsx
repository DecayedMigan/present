import { useEffect, useRef, useState } from 'react'
import { ArrowDownRight, Pause, Play } from 'lucide-react'
import peaks from './waveform.json'

const assets = './'
const teresa = {
  artist: 'Teresa Teng',
  title: 'I Only Care About You',
  era: '1987 · Mandopop',
  themes: 'Devotion · Loyalty · Enduring Love',
  art: 'i-only-care-about-you.webp',
  alt: 'Teresa Teng’s I Only Care About You album cover',
  audio: 'teresa-teng-excerpt.mp3',
  playLabel: 'Play original',
}
const hotdog = {
  artist: 'MC HotDog',
  title: 'Qing Shu Nü 27',
  era: '2012 · Taiwanese Hip-Hop',
  themes: 'Desire · Infidelity · Emotional Conflict',
  art: 'ghetto-superstar.webp',
  alt: 'MC HotDog’s Ghetto Superstar album cover',
  audio: 'mc-hotdog-excerpt.mp3',
  playLabel: 'Play new track',
}

const references = {
  schloss: 'https://obnb.uk/p9716893-making-beats-the-art-of-sample-based-hip-hop',
  schweig: 'https://press.uchicago.edu/ucp/books/book/chicago/R/bo173086739.html',
  teresa: 'https://music.apple.com/us/album/1821474888',
  hotdog: 'https://www.youtube.com/watch?v=IZTX7xKSeR0',
}

function Wave({ values = peaks, className = '' }: { values?: number[]; className?: string }) {
  return (
    <svg className={`wave ${className}`} viewBox={`0 0 ${values.length * 3} 100`} preserveAspectRatio="none" aria-hidden="true">
      <path d={values.map((value, i) => `M${i * 3 + 1},${50 - value * .46}v${value * .92}`).join(' ')} />
    </svg>
  )
}

function Cover({ recording }: { recording: typeof teresa }) {
  return <img className="record-sleeve" src={assets + recording.art} alt={recording.alt} width="640" height="640" />
}

export function TitleSlide() {
  return (
    <div className="title-layout">
      <div className="title-copy">
        <p className="eyebrow">East Asian Music · Project Presentation</p>
        <h1 id="slide-title"><span>From Old Records</span>{' '}<span>to New Stories</span></h1>
        <p className="title-subtitle">Sampling and Cultural Recontextualization in <span>Taiwanese Hip-Hop</span></p>
        <Wave className="title-wave" />
      </div>
      <div className="sleeve-pair">
        <figure className="sleeve-first">
          <Cover recording={teresa} />
          <figcaption><span>Teresa Teng</span><time>1987</time></figcaption>
        </figure>
        <figure className="sleeve-second">
          <Cover recording={hotdog} />
          <figcaption><span>MC HotDog</span><time>2012</time></figcaption>
        </figure>
      </div>
    </div>
  )
}

export function HipHopIntroSlide() {
  return (
    <div className="intro-layout">
      <header className="slide-heading">
        <h1 id="slide-title">Hip-Hop and Sampling</h1>
      </header>
      <div className="intro-prose">
        <p>Hip-hop emerged in New York in the 1970s. One of its most influential musical techniques is sampling, where producers take fragments from existing recordings and transform them into new music.</p>
        <p>At first, this might sound like copying. However, as ethnomusicologist Joseph Schloss explains in his book <cite>Making Beats</cite>, hip-hop producers have developed their own aesthetic and ethical principles around sampling.</p>
      </div>
    </div>
  )
}

const techniques = [
  ['Chopping', 'Isolate musical fragments'],
  ['Pitch & Tempo', 'Transform the sound'],
  ['Rearrangement', 'Create new musical patterns'],
  ['Layering', 'Introduce rhythm and texture'],
]
const fragments = Array.from({ length: 4 }, (_, i) => peaks.slice(i * 36, (i + 1) * 36))

export function SamplingSlide() {
  const [step, setStep] = useState(0)
  return (
    <div className="sampling-layout">
      <div className="sampling-notes">
        <header className="slide-heading">
          <h1 id="slide-title">The Art of Sampling</h1>
          <p>How existing sounds become new music.</p>
        </header>
        <div className="definition">
          <p className="eyebrow">What is sampling?</p>
          <p>The creative reuse and transformation of fragments from existing sound recordings.</p>
        </div>
        <a className="slide-source" href={references.schloss} target="_blank" rel="noreferrer">Joseph G. Schloss · <cite>Making Beats</cite> (2004)</a>
      </div>
      <div className="sampling-board">
        <div className="wave-workbench">
          <div className="wave-label">Source recording</div>
          <div className="wave-source"><Wave /></div>
          <div className="wave-label wave-output-label" aria-live="polite">{techniques[step][0]}</div>
          <div className={`wave-cutout phase-${step}`} aria-label="Waveform transformation" role="img">
            {fragments.map((values, i) => (
              <div className={`fragment fragment-${i}`} key={i}>
                <Wave values={values} /><span>{'ABCD'[i]}</span>
              </div>
            ))}
            {step === 3 && <div className="beat-marks" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} />)}</div>}
          </div>
        </div>
        <div className="techniques" aria-label="Sampling techniques">
          {techniques.map(([name, summary], i) => (
            <button key={name} type="button" aria-pressed={step === i} onClick={() => setStep(i)}>
              <strong>{name}</strong><span>{summary}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function ComparisonSlide() {
  const players = useRef<(HTMLAudioElement | null)[]>([])
  const [playing, setPlaying] = useState<number | null>(null)
  const [positions, setPositions] = useState([0, 0])
  const [failure, setFailure] = useState('')
  useEffect(() => {
    const mounted = players.current.slice()
    return () => mounted.forEach(player => player?.pause())
  }, [])

  async function toggle(index: number) {
    const player = players.current[index]
    if (!player) return
    setFailure('')
    if (!player.paused) { player.pause(); return }
    players.current.forEach((other, i) => { if (i !== index) other?.pause() })
    try { await player.play() }
    catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setFailure('This excerpt could not play. Try the button again.')
    }
  }

  return (
    <>
      <header className="slide-heading">
        <h1 id="slide-title">Sampling Transforms Cultural Meaning</h1>
      </header>
      <div className="record-comparison">
        {[teresa, hotdog].map((recording, index) => (
          <figure className={`record-comparison-card recording-${index}`} key={recording.artist}>
            <Cover recording={recording} />
            <figcaption>
              <div className="record-copy">
                <p className="eyebrow">{recording.era}</p>
                <p className="record-artist">{recording.artist}</p>
                <h2>{recording.title}</h2>
                <p className="record-themes">{recording.themes}</p>
              </div>
              <div className="record-transport">
                <button className="audio-toggle" type="button" onClick={() => void toggle(index)}>
                  {playing === index ? <Pause size={15} /> : <Play size={15} />}
                  {playing === index ? 'Pause excerpt' : recording.playLabel}
                </button>
                <progress aria-label={`${recording.title} excerpt playback`} max={1} value={positions[index]} />
              </div>
              <audio
                ref={player => { players.current[index] = player }}
                src={assets + recording.audio}
                preload="none"
                onPlay={() => setPlaying(index)}
                onPause={() => setPlaying(current => current === index ? null : current)}
                onEnded={() => setPlaying(current => current === index ? null : current)}
                onTimeUpdate={event => {
                  const { currentTime, duration } = event.currentTarget
                  if (duration > 0) setPositions(old => old.map((value, i) => i === index ? currentTime / duration : value))
                }}
              />
            </figcaption>
          </figure>
        ))}
      </div>
      {failure && <p role="status" className="audio-error">{failure}</p>}
      <div className="research-question">
        <p>How can the same melody express such different ideas?</p>
        <p>To understand this, let's first experience how sampling works.</p>
      </div>
    </>
  )
}

export function LocalizationSlide() {
  return (
    <>
      <header className="slide-heading">
        <h1 id="slide-title">Global Sounds, Local Stories</h1>
        <p>How musical traditions travel across cultural boundaries.</p>
      </header>
      <div className="confluence">
        <svg className="confluence-lines" viewBox="0 0 960 330" preserveAspectRatio="none" aria-hidden="true">
          <path className="melody-line" d="M15 155 H555 C617 155 641 174 696 174 H940" />
          <path className="hiphop-line" d="M15 310 H555 C617 310 641 174 696 174" />
          <path className="flow melody-line" d="M15 155 H555 C617 155 641 174 696 174 H940" />
          <path className="flow hiphop-line" d="M15 310 H555 C617 310 641 174 696 174" />
        </svg>
        <article className="confluence-node japan">
          <span className="eyebrow">1986 · Japanese pop</span>
          <h2>Toki no Nagare ni Mi o Makase</h2>
          <p>Teresa Teng records the melody in Japanese.</p>
        </article>
        <article className="confluence-node mandopop">
          <span className="eyebrow">1987 · Mandopop</span>
          <h2>I Only Care About You</h2>
          <p>The melody takes on new Mandarin lyrics.</p>
        </article>
        <article className="confluence-node hiphop">
          <span className="eyebrow">1970s–80s · United States</span>
          <h2>Hip-hop</h2>
          <p>DJs isolate and extend breaks.</p>
        </article>
        <article className="confluence-node beatmaking">
          <span className="eyebrow">Sample-based hip-hop</span>
          <h2>Beatmaking</h2>
          <p>Chopping, looping, and layering become compositional tools.</p>
        </article>
        <article className="confluence-node taiwan">
          <span className="eyebrow">2012 · Taiwan</span>
          <h2>Qing Shu Nü 27</h2>
          <p>MC HotDog and Miaca Kuan bring the melody into Taiwanese hip-hop.</p>
        </article>
      </div>
      <div className="localization-note">
        <p>Localization happens through sound as well as lyrics.</p>
        <a className="slide-source" href={references.schweig} target="_blank" rel="noreferrer">Meredith Schweig · <cite>Renegade Rhymes</cite> (2022)</a>
      </div>
    </>
  )
}

export function MeaningSlide() {
  return (
    <>
      <header className="slide-heading">
        <h1 id="slide-title">Same Melody, Different Meaning</h1>
        <p>Music carries meaning beyond its original sound.</p>
      </header>
      <div className="meaning-pair">
        <article>
          <p className="eyebrow">1987 · Original Context</p>
          <h2>Romantic Ideals</h2>
          <ul><li>Exclusive love</li><li>Emotional devotion</li><li>Enduring commitment</li></ul>
        </article>
        <article>
          <p className="eyebrow">2012 · New Context</p>
          <h2>Lived Experience</h2>
          <ul><li>Missed opportunities</li><li>Conflicting desires</li><li>Moral uncertainty</li></ul>
        </article>
        <Wave className="shared-wave" />
      </div>
      <div className="schweig-context">
        <p>In her book <cite>Renegade Rhymes</cite>, Meredith Schweig examines how Taiwanese rap developed into a form of local storytelling, particularly in the decades following the end of martial law.</p>
        <p>I would argue that this localization happens through sound as well as lyrics.</p>
      </div>
      <p className="closing-line">Preserving memory. Challenging meaning. Creating new stories.</p>
    </>
  )
}

export function ConclusionSlide() {
  return (
    <div className="conclusion-layout">
      <div className="conclusion-title">
        <header className="slide-heading">
          <h1 id="slide-title">The Past Is a Creative Resource</h1>
        </header>
        <div className="thank-you">
          <p>Old Sounds.<br /><em>New Stories.</em></p>
          <span>Thank You.</span>
        </div>
      </div>
      <div className="conclusion-notes">
        <div className="takeaways">
          <article><h2>Musical Innovation</h2><p>Transforming existing sounds into new musical expressions.</p></article>
          <article><h2>Cultural Localization</h2><p>Connecting global musical forms with local traditions.</p></article>
          <article><h2>Cultural Memory</h2><p>Reinterpreting inherited emotions, values, and identities.</p></article>
        </div>
        <div className="references">
          <h2>References</h2>
          <ul>
            <li><a href={references.schloss} target="_blank" rel="noreferrer">Schloss, J. G. (2004). <cite>Making Beats: The Art of Sample-Based Hip-Hop.</cite> <ArrowDownRight /></a></li>
            <li><a href={references.schweig} target="_blank" rel="noreferrer">Schweig, M. (2022). <cite>Renegade Rhymes: Rap Music, Narrative, and Knowledge in Taiwan.</cite> <ArrowDownRight /></a></li>
            <li><a href={references.teresa} target="_blank" rel="noreferrer">Teresa Teng (1987). <cite>I Only Care About You.</cite> <ArrowDownRight /></a></li>
            <li><a href={references.hotdog} target="_blank" rel="noreferrer">MC HotDog feat. Miaca Kuan (2012). <cite>Qing Shu Nü 27.</cite> <ArrowDownRight /></a></li>
          </ul>
        </div>
      </div>
    </div>
  )
}
