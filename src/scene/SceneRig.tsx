import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils, type Group } from 'three'
import { JewelCase } from './JewelCase'
import { useDiscTransition } from './useDiscTransition'
import { usePresentationStore } from '../store/presentationStore'

interface SceneRigProps {
  reducedMotion: boolean
  isPlaying: boolean
}

export function SceneRig({ reducedMotion, isPlaying }: SceneRigProps) {
  const rigRef = useRef<Group>(null)
  const lidRef = useRef<Group>(null)
  const discRef = useRef<Group>(null)
  useDiscTransition(lidRef, discRef, reducedMotion)

  useFrame((state, delta) => {
    if (!rigRef.current) return
    const swapping = usePresentationStore.getState().isAnimating
    const scale = MathUtils.damp(rigRef.current.scale.x, swapping ? 1.04 : 0.9, 4, delta)
    rigRef.current.scale.setScalar(scale)
    if (isPlaying && discRef.current && !reducedMotion && !usePresentationStore.getState().isAnimating) {
      discRef.current.rotation.y += delta * 0.85
    }
    if (reducedMotion) {
      rigRef.current.rotation.set(-0.19, -0.12, -0.035)
      return
    }
    const targetY = state.pointer.x * 0.09 - 0.12
    const targetX = -0.19 - state.pointer.y * 0.045
    rigRef.current.rotation.y = MathUtils.damp(rigRef.current.rotation.y, targetY, 4, delta)
    rigRef.current.rotation.x = MathUtils.damp(rigRef.current.rotation.x, targetX, 4, delta)
  })

  return (
    <group ref={rigRef} position={[0, -0.48, 0.2]} rotation={[-0.19, -0.12, -0.035]} scale={0.64}>
      <JewelCase lidRef={lidRef} discRef={discRef} />
    </group>
  )
}
