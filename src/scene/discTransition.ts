export type TransitionPhase = 'opening' | 'removing' | 'inserting' | 'closing' | 'complete'

export interface TransitionTiming {
  open: number
  remove: number
  insert: number
  close: number
  total: number
}

export function transitionTiming(reducedMotion: boolean): TransitionTiming {
  if (reducedMotion) return { open: 0, remove: 0, insert: 0, close: 0, total: 0 }
  const timing = { open: 0.72, remove: 0.82, insert: 0.9, close: 0.78 }
  return { ...timing, total: timing.open + timing.remove + timing.insert + timing.close }
}

export function getTransitionPhase(progress: number): TransitionPhase {
  const safeProgress = Math.max(0, Math.min(1, progress))
  if (safeProgress >= 1) return 'complete'
  if (safeProgress < 0.22) return 'opening'
  if (safeProgress < 0.48) return 'removing'
  if (safeProgress < 0.76) return 'inserting'
  return 'closing'
}
