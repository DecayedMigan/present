import { describe, expect, it } from 'vitest'
import { keyboardIntent, wrapIndex } from './navigation'

describe('wrapIndex', () => {
  it('wraps forward and backward within a collection', () => {
    expect(wrapIndex(4, 4)).toBe(0)
    expect(wrapIndex(-1, 4)).toBe(3)
    expect(wrapIndex(2, 4)).toBe(2)
  })
})

describe('keyboardIntent', () => {
  it('maps presentation keys to navigation intents', () => {
    expect(keyboardIntent('ArrowRight')).toEqual({ type: 'section', delta: 1 })
    expect(keyboardIntent('ArrowUp')).toEqual({ type: 'disc', delta: -1 })
    expect(keyboardIntent('2')).toEqual({ type: 'disc-direct', index: 1 })
    expect(keyboardIntent('f')).toEqual({ type: 'fullscreen' })
    expect(keyboardIntent('Tab')).toBeNull()
  })
})
