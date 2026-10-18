import { useEffect, type RefObject } from 'react'
import gsap from 'gsap'
import { useThree } from '@react-three/fiber'
import { Vector3, type Group } from 'three'
import { usePresentationStore } from '../store/presentationStore'
import { transitionTiming } from './discTransition'
import { getStagePose } from './stageLayout'

export function settleDiscTransition(lid: Group, disc: Group): void {
  lid.rotation.set(0, 0, 0)
  disc.position.set(0, 0.34, 0)
  disc.rotation.set(0, 0, 0)
  const store = usePresentationStore.getState()
  store.commitPendingDisc()
  usePresentationStore.getState().finishTransition()
}

export function useDiscTransition(
  lidRef: RefObject<Group | null>,
  discRef: RefObject<Group | null>,
  reducedMotion: boolean,
): void {
  const isAnimating = usePresentationStore((state) => state.isAnimating)
  const getThree = useThree((state) => state.get)

  useEffect(() => {
    if (!isAnimating || !lidRef.current || !discRef.current) return
    const targetDisc = usePresentationStore.getState().pendingDiscIndex
    if (targetDisc === null) return

    const lid = lidRef.current
    const disc = discRef.current
    if (reducedMotion) {
      settleDiscTransition(lid, disc)
      return
    }
    const timing = transitionTiming(false)
    const { camera, viewport, size } = getThree()
    const view = viewport.getCurrentViewport(camera, new Vector3())
    const fullPose = getStagePose(size.width, size.height, view.width, view.height, null, true)
    const exitX = view.width / (2 * fullPose.scale) + 3.5
    const timeline = gsap.timeline({
      delay: 0.5,
      defaults: { overwrite: 'auto' },
      onComplete: () => usePresentationStore.getState().finishTransition(),
    })

    timeline
      .to(lid.rotation, { x: -1.42, duration: timing.open, ease: 'power3.inOut' })
      .to(disc.position, { y: 1.25, duration: timing.remove * 0.42, ease: 'power2.out' }, '-=0.12')
      .to(disc.rotation, { z: 0.18, duration: timing.remove * 0.42, ease: 'power2.inOut' }, '<')
      .to(disc.position, { x: exitX, y: 1.7, duration: timing.remove * 0.58, ease: 'power3.in' })
      .call(() => {
        usePresentationStore.getState().commitPendingDisc()
        disc.position.set(-exitX, 1.7, 0)
        disc.rotation.set(0, 0, -0.18)
      })
      .to(disc.position, { x: 0, y: 1.25, duration: timing.insert * 0.56, ease: 'power3.out' })
      .to(disc.rotation, { z: 0, duration: timing.insert * 0.34, ease: 'power2.out' }, '<')
      .to(disc.position, { y: 0.34, duration: timing.insert * 0.44, ease: 'power2.inOut' })
      .to(lid.rotation, { x: 0, duration: timing.close, ease: 'power3.inOut' }, '+=0.08')

    return () => {
      timeline.kill()
    }
  }, [discRef, getThree, isAnimating, lidRef, reducedMotion])
}
