import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils, Vector3, type Group } from 'three'
import { JewelCase } from './JewelCase'
import { useDiscTransition } from './useDiscTransition'
import { usePresentationStore } from '../store/presentationStore'
import { getStagePose, type StageRect } from './stageLayout'

interface SceneRigProps {
  reducedMotion: boolean
  isPlaying: boolean
  anchorRef: RefObject<HTMLDivElement | null>
}

export function SceneRig({ reducedMotion, isPlaying, anchorRef }: SceneRigProps) {
  const rigRef = useRef<Group>(null)
  const lidRef = useRef<Group>(null)
  const discRef = useRef<Group>(null)
  const anchorRect = useRef<StageRect | null>(null)
  const initialized = useRef(false)
  const vectors = useMemo(() => ({ origin: new Vector3(), right: new Vector3(), up: new Vector3(), target: new Vector3() }), [])
  useLayoutEffect(() => {
    const anchor = anchorRef.current
    if (!anchor) return
    const update = () => { anchorRect.current = anchor.getBoundingClientRect() }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(anchor)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [anchorRef])
  useDiscTransition(lidRef, discRef, reducedMotion)

  useFrame((state, delta) => {
    if (!rigRef.current) return
    const swapping = usePresentationStore.getState().isAnimating
    const view = state.viewport.getCurrentViewport(state.camera, vectors.origin)
    const pose = getStagePose(state.size.width, state.size.height, view.width, view.height, anchorRect.current, swapping)
    vectors.right.setFromMatrixColumn(state.camera.matrixWorld, 0)
    vectors.up.setFromMatrixColumn(state.camera.matrixWorld, 1)
    vectors.target.copy(vectors.right).multiplyScalar(pose.x).addScaledVector(vectors.up, pose.y)
    const blend = reducedMotion || !initialized.current ? 1 : 1 - Math.exp(-7 * delta)
    rigRef.current.position.lerp(vectors.target, blend)
    const scale = MathUtils.lerp(rigRef.current.scale.x, pose.scale, blend)
    rigRef.current.scale.setScalar(scale)
    initialized.current = true
    if (isPlaying && discRef.current && !reducedMotion && !usePresentationStore.getState().isAnimating) {
      discRef.current.rotation.y += delta * 0.85
    }
    if (reducedMotion) {
      rigRef.current.rotation.set(-0.19, -0.12, -0.035)
      return
    }
    const targetY = (swapping ? 0 : state.pointer.x * 0.09) - 0.12
    const targetX = -0.19 - (swapping ? 0 : state.pointer.y * 0.045)
    rigRef.current.rotation.y = MathUtils.damp(rigRef.current.rotation.y, targetY, 4, delta)
    rigRef.current.rotation.x = MathUtils.damp(rigRef.current.rotation.x, targetX, 4, delta)
  })

  return (
    <group ref={rigRef} rotation={[-0.19, -0.12, -0.035]}>
      <JewelCase lidRef={lidRef} discRef={discRef} />
    </group>
  )
}
