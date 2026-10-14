export type KeyboardIntent =
  | { type: 'section'; delta: -1 | 1 }
  | { type: 'disc'; delta: -1 | 1 }
  | { type: 'disc-direct'; index: number }
  | { type: 'fullscreen' }

export function wrapIndex(index: number, length: number): number {
  if (length <= 0) return 0
  return ((index % length) + length) % length
}

export function keyboardIntent(key: string): KeyboardIntent | null {
  if (key === 'ArrowLeft') return { type: 'section', delta: -1 }
  if (key === 'ArrowRight') return { type: 'section', delta: 1 }
  if (key === 'ArrowUp') return { type: 'disc', delta: -1 }
  if (key === 'ArrowDown') return { type: 'disc', delta: 1 }
  if (/^[1-3]$/.test(key)) return { type: 'disc-direct', index: Number(key) - 1 }
  if (key.toLowerCase() === 'f') return { type: 'fullscreen' }
  return null
}
