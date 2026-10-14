import { useEffect } from 'react'
import { chapters } from '../content/chapters'
import { keyboardIntent, wrapIndex } from '../lib/navigation'
import { usePresentationStore } from '../store/presentationStore'

export async function toggleFullscreen(): Promise<void> {
  if (document.fullscreenElement) {
    await document.exitFullscreen()
  } else {
    await document.documentElement.requestFullscreen()
  }
}

export function usePresentationKeyboard(reducedMotion: boolean): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof Element &&
        target.matches('input, textarea, select, [contenteditable="true"]')
      ) return

      const intent = keyboardIntent(event.key)
      if (!intent) return
      event.preventDefault()

      const state = usePresentationStore.getState()
      if (state.isAnimating && intent.type !== 'fullscreen') return
      if (intent.type === 'section') state.stepSection(intent.delta)
      if (intent.type === 'disc') {
        state.requestDisc(
          wrapIndex(state.currentDiscIndex + intent.delta, chapters.length),
          reducedMotion,
        )
      }
      if (intent.type === 'disc-direct') state.requestDisc(intent.index, reducedMotion)
      if (intent.type === 'fullscreen') void toggleFullscreen()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [reducedMotion])
}
