import { useEffect, useMemo, type RefObject } from 'react'
import { CanvasTexture, Path, Shape, ExtrudeGeometry, SRGBColorSpace, type Group } from 'three'
import { chapters, type Chapter } from '../content/chapters'
import { usePresentationStore } from '../store/presentationStore'

interface DiscProps {
  discRef: RefObject<Group | null>
}

function makeDiscLabelTexture(chapter: Chapter): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(512, 470, 60, 512, 512, 520)
  gradient.addColorStop(0, chapter.accentSoft)
  gradient.addColorStop(0.55, '#172023')
  gradient.addColorStop(1, '#080a0b')
  context.fillStyle = gradient
  context.fillRect(0, 0, 1024, 1024)

  context.strokeStyle = chapter.accent
  context.lineWidth = 3
  for (let radius = 210; radius < 480; radius += 44) {
    context.globalAlpha = 0.12 + radius / 1800
    context.beginPath()
    context.arc(512, 512, radius, 0, Math.PI * 2)
    context.stroke()
  }

  context.globalAlpha = 1
  context.fillStyle = chapter.accent
  context.font = '600 34px Arial, sans-serif'
  context.letterSpacing = '8px'
  context.fillText(chapter.catalogue, 110, 155)
  context.fillStyle = '#f3f0e8'
  context.font = '112px Georgia, serif'
  context.fillText(chapter.title, 108, 300)
  context.fillStyle = 'rgba(243,240,232,.7)'
  context.font = '28px Georgia, serif'
  context.fillText(`${chapter.artist}  ·  ${chapter.year}`, 114, 360)

  context.save()
  context.translate(760, 730)
  context.rotate(-0.4)
  context.strokeStyle = chapter.accent
  context.lineWidth = 14
  context.globalAlpha = 0.65
  context.beginPath()
  context.moveTo(-170, 150)
  context.quadraticCurveTo(-20, -160, 150, -120)
  context.stroke()
  context.restore()

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function Disc({ discRef }: DiscProps) {
  const currentDiscIndex = usePresentationStore((state) => state.currentDiscIndex)
  const chapter = chapters[currentDiscIndex]
  const texture = useMemo(() => makeDiscLabelTexture(chapter), [chapter])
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

  useEffect(() => () => discGeometry.dispose(), [discGeometry])
  useEffect(() => () => texture.dispose(), [texture])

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
