import { beforeEach, describe, expect, it } from 'vitest'
import { initialPresentationState, usePresentationStore } from './presentationStore'

describe('presentation store', () => {
  beforeEach(() => {
    usePresentationStore.setState(initialPresentationState)
  })

  it('locks selection while a disc transition is active', () => {
    expect(usePresentationStore.getState().requestDisc(1)).toBe(true)
    expect(usePresentationStore.getState()).toMatchObject({
      currentDiscIndex: 0,
      pendingDiscIndex: 1,
      isAnimating: true,
    })

    expect(usePresentationStore.getState().requestDisc(2)).toBe(false)
    expect(usePresentationStore.getState().pendingDiscIndex).toBe(1)
  })

  it('commits a pending chapter and resets its section during insertion', () => {
    usePresentationStore.getState().selectSection(2)
    usePresentationStore.getState().requestDisc(1)
    usePresentationStore.getState().commitPendingDisc()

    expect(usePresentationStore.getState()).toMatchObject({
      currentDiscIndex: 1,
      currentSectionIndex: 0,
      pendingDiscIndex: null,
      isAnimating: true,
    })

    usePresentationStore.getState().finishTransition()
    expect(usePresentationStore.getState().isAnimating).toBe(false)
  })

  it('changes immediately when reduced motion is requested', () => {
    expect(usePresentationStore.getState().requestDisc(2, true)).toBe(true)
    expect(usePresentationStore.getState()).toMatchObject({
      currentDiscIndex: 2,
      currentSectionIndex: 0,
      pendingDiscIndex: null,
      isAnimating: false,
    })
  })

  it('rejects invalid and already-active disc requests', () => {
    expect(usePresentationStore.getState().requestDisc(-1)).toBe(false)
    expect(usePresentationStore.getState().requestDisc(3)).toBe(false)
    expect(usePresentationStore.getState().requestDisc(0)).toBe(false)
  })

  it('settles a pending request and switches immediately after the scene fails', () => {
    usePresentationStore.getState().requestDisc(1)
    usePresentationStore.getState().disableScene()

    expect(usePresentationStore.getState()).toMatchObject({
      sceneAvailable: false,
      currentDiscIndex: 1,
      pendingDiscIndex: null,
      isAnimating: false,
    })

    expect(usePresentationStore.getState().requestDisc(2)).toBe(true)
    expect(usePresentationStore.getState()).toMatchObject({
      currentDiscIndex: 2,
      pendingDiscIndex: null,
      isAnimating: false,
    })
  })
})
