import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import type { Chapter } from '../content/chapters'
import { usePresentationStore } from '../store/presentationStore'

interface AudioPlayerProps {
  chapter: Chapter
  onPlayingChange: (isPlaying: boolean) => void
}

export function AudioPlayer({ chapter, onPlayingChange }: AudioPlayerProps) {
  const isAnimating = usePresentationStore((state) => state.isAnimating)
  const audioRef = useRef<HTMLAudioElement>(null)
  const previousChapterId = useRef(chapter.id)
  const [isPlaying, setIsPlaying] = useState(false)

  const updatePlaying = (next: boolean) => {
    setIsPlaying(next)
    onPlayingChange(next)
  }

  const play = () => {
    const audio = audioRef.current
    if (!audio) return
    updatePlaying(true)
    void Promise.resolve(audio.play()).catch(() => updatePlaying(false))
  }

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || previousChapterId.current === chapter.id) return
    previousChapterId.current = chapter.id
    audio.pause()
    audio.currentTime = 0
    updatePlaying(false)
    play()
  // chapter.id intentionally drives the automatic preview after a disc swap.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter.id])

  const toggle = () => {
    const audio = audioRef.current
    if (!audio) return
    if (isPlaying) {
      audio.pause()
      updatePlaying(false)
    } else {
      play()
    }
  }

  return (
    <div className="audio-player" inert={isAnimating} aria-hidden={isAnimating || undefined}>
      <audio ref={audioRef} src={chapter.audio} preload="metadata" onEnded={() => updatePlaying(false)} />
      <div className="song-info">
        <h2>{chapter.title}</h2>
        <p>{chapter.artist}</p>
        <span>{chapter.album} · {chapter.year}</span>
      </div>
      <div className="playback-controls">
        <button
          type="button"
          className="play-button"
          onClick={toggle}
          aria-label={`${isPlaying ? '暂停' : '播放'}《${chapter.title}》`}
        >
          {isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
        </button>
        <div className="now-playing">
          <span>{isPlaying ? '正在播放' : '聆听原曲'}</span>
        </div>
        <div className={isPlaying ? 'audio-pulse active' : 'audio-pulse'} aria-hidden="true">
          <i /><i /><i /><i />
        </div>
      </div>
    </div>
  )
}
