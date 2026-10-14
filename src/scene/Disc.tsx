import { useEffect, useMemo, type RefObject } from 'react'
import { useTexture } from '@react-three/drei'
import { Path, Shape, ExtrudeGeometry, SRGBColorSpace, type Group } from 'three'
import { chapters } from '../content/chapters'
import { usePresentationStore } from '../store/presentationStore'

interface DiscProps {
  discRef: RefObject<Group | null>
}

export function Disc({ discRef }: DiscProps) {
  const currentDiscIndex = usePresentationStore((state) => state.currentDiscIndex)
  const chapter = chapters[currentDiscIndex]
  const texture = useTexture(chapter.artwork)
  const discGeometry = useMemo(() => {
    const shape = new Shape()
    shape.absarc(0, 0, 2.35, 0, Math.PI * 2, false)
    const hole = new Path()
    hole.absarc(0, 0, 0.245, 0, Math.PI * 2, true)
    shape.holes.push(hole)
    const geometry = new ExtrudeGeometry(shape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.018,
      bevelThickness: 0.014,
      curveSegments: 96,
    })
    geometry.center()
    geometry.rotateX(-Math.PI / 2)
    return geometry
  }, [])

  useEffect(() => {
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    texture.needsUpdate = true
  }, [texture])

  useEffect(() => () => discGeometry.dispose(), [discGeometry])

  return (
    <group ref={discRef} position={[0, 0.34, 0]}>
      <mesh geometry={discGeometry} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#bfc8cf"
          metalness={0.84}
          roughness={0.18}
          clearcoat={1}
          clearcoatRoughness={0.08}
          iridescence={1}
          iridescenceIOR={1.8}
          iridescenceThicknessRange={[120, 520]}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.044, 0]}>
        <ringGeometry args={[0.44, 2.27, 96]} />
        <meshStandardMaterial map={texture} metalness={0.2} roughness={0.34} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.052, 0]}>
        <ringGeometry args={[0.25, 0.45, 64]} />
        <meshPhysicalMaterial color={chapter.accent} metalness={0.72} roughness={0.14} clearcoat={1} />
      </mesh>
      {[1.28, 1.52, 1.77, 2.04, 2.22].map((radius) => (
        <mesh key={radius} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
          <torusGeometry args={[radius, 0.005, 8, 128]} />
          <meshBasicMaterial color="#d8f4ff" transparent opacity={0.28} />
        </mesh>
      ))}
    </group>
  )
}
