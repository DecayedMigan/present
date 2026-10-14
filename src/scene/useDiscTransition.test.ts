import { beforeEach, describe, expect, it } from 'vitest'
import { Group } from 'three'
import { settleDiscTransition } from './useDiscTransition'
import { initialPresentationState, usePresentationStore } from '../store/presentationStore'

describe('settleDiscTransition', () => {
  beforeEach(() => usePresentationStore.setState(initialPresentationState))

  it('finishes a pending swap immediately and restores the closed pose', () => {
    const lid = new Group()
    const disc = new Group()
    lid.rotation.x = -1.2
    disc.position.set(5, 2, 0)
    disc.rotation.z = 0.3
    usePresentationStore.getState().requestDisc(2)

    settleDiscTransition(lid, disc)

    expect(lid.rotation.x).toBe(0)
    expect(disc.position.toArray()).toEqual([0, 0.34, 0])
    expect(disc.rotation.z).toBe(0)
    expect(usePresentationStore.getState()).toMatchObject({
      currentDiscIndex: 2,
      pendingDiscIndex: null,
      isAnimating: false,
    })
  })

  it('releases the lock after content was already committed', () => {
    const lid = new Group()
    const disc = new Group()
    usePresentationStore.getState().requestDisc(1)
    usePresentationStore.getState().commitPendingDisc()

    settleDiscTransition(lid, disc)

    expect(usePresentationStore.getState()).toMatchObject({
      currentDiscIndex: 1,
      pendingDiscIndex: null,
      isAnimating: false,
    })
  })
})
