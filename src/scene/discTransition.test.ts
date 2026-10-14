import { describe, expect, it } from 'vitest'
import { getTransitionPhase, transitionTiming } from './discTransition'

describe('disc transition choreography', () => {
  it('maps normalized progress to the physical swap phases', () => {
    expect(getTransitionPhase(0)).toBe('opening')
    expect(getTransitionPhase(0.28)).toBe('removing')
    expect(getTransitionPhase(0.52)).toBe('inserting')
    expect(getTransitionPhase(0.9)).toBe('closing')
    expect(getTransitionPhase(1)).toBe('complete')
  })

  it('collapses every timed phase for reduced motion', () => {
    expect(transitionTiming(false).total).toBeGreaterThan(2)
    expect(transitionTiming(true)).toEqual({
      open: 0,
      remove: 0,
      insert: 0,
      close: 0,
      total: 0,
    })
  })
})
