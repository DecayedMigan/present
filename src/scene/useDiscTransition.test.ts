import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Group, PerspectiveCamera } from 'three'
import gsap from 'gsap'
import { settleDiscTransition, useDiscTransition } from './useDiscTransition'
import { initialPresentationState, usePresentationStore } from '../store/presentationStore'

const { getThree } = vi.hoisted(() => ({ getThree: vi.fn() }))
vi.mock('@react-three/fiber', () => ({ useThree: () => getThree }))

describe('animated disc swap', () => {
  it('runs the real timeline through opening, artwork commit, insertion and closing', () => {
    usePresentationStore.setState(initialPresentationState)
    getThree.mockReturnValue({
      camera: new PerspectiveCamera(),
      size: { width: 1920, height: 1080 },
      viewport: { getCurrentViewport: () => ({ width: 16, height: 9 }) },
    })
    const lidRef = { current: new Group() }
    const discRef = { current: new Group() }
    discRef.current.position.y = 0.34
    const { unmount } = renderHook(() => useDiscTransition(lidRef, discRef, false))
    act(() => { usePresentationStore.getState().requestDisc(1) })
    const timeline = gsap.globalTimeline.getChildren(false, false, true)[0] as gsap.core.Timeline
    expect(timeline.duration()).toBeGreaterThan(3)
    act(() => { timeline.time(1) })
    expect(lidRef.current.rotation.x).toBeCloseTo(-1.42)
    expect(discRef.current.position.y).toBeGreaterThan(1)
    expect(usePresentationStore.getState().currentDiscIndex).toBe(0)
    act(() => { timeline.time(1.5) })
    expect(usePresentationStore.getState().currentDiscIndex).toBe(1)
    expect(usePresentationStore.getState().isAnimating).toBe(true)
    expect(discRef.current.position.x).toBeLessThan(0)
    act(() => { timeline.progress(1) })
    expect(lidRef.current.rotation.x).toBe(0)
    expect(discRef.current.position.y).toBeCloseTo(0.34)
    expect(discRef.current.position.x).toBe(0)
    expect(usePresentationStore.getState().isAnimating).toBe(false)
    unmount()
  })
})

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
