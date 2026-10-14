import type { RefObject } from 'react'
import { Edges, RoundedBox } from '@react-three/drei'
import type { Group } from 'three'
import { Disc } from './Disc'

interface JewelCaseProps {
  lidRef: RefObject<Group | null>
  discRef: RefObject<Group | null>
}

function PlasticMaterial({ opacity = 0.42 }: { opacity?: number }) {
  return (
    <meshPhysicalMaterial
      color="#d9eff2"
      metalness={0.02}
      roughness={0.08}
      transmission={0.82}
      thickness={0.38}
      ior={1.48}
      transparent
      opacity={opacity}
      clearcoat={1}
      clearcoatRoughness={0.05}
      envMapIntensity={1.5}
      depthWrite={false}
    />
  )
}

function CaseBar({ position, scale }: { position: [number, number, number]; scale: [number, number, number] }) {
  return (
    <RoundedBox args={scale} radius={0.055} smoothness={4} position={position} castShadow>
      <PlasticMaterial opacity={0.62} />
    </RoundedBox>
  )
}

export function JewelCase({ lidRef, discRef }: JewelCaseProps) {
  return (
    <group>
      <RoundedBox args={[6.82, 0.22, 5.82]} radius={0.11} smoothness={5} position={[0, 0, 0]} receiveShadow>
        <PlasticMaterial opacity={0.34} />
        <Edges color="#bad0d2" transparent opacity={0.36} />
      </RoundedBox>

      <mesh position={[0, 0.15, 0]} receiveShadow>
        <cylinderGeometry args={[2.62, 2.62, 0.08, 96]} />
        <meshPhysicalMaterial color="#111416" roughness={0.32} metalness={0.18} transparent opacity={0.82} />
      </mesh>
      <mesh position={[0, 0.23, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.45, 0.055, 16, 128]} />
        <meshStandardMaterial color="#2b3032" roughness={0.34} metalness={0.55} />
      </mesh>

      <mesh position={[0, 0.29, 0]} castShadow>
        <cylinderGeometry args={[0.31, 0.39, 0.28, 48]} />
        <meshPhysicalMaterial color="#cbd9dc" roughness={0.12} transmission={0.48} thickness={0.2} transparent opacity={0.8} />
      </mesh>
      <mesh position={[0, 0.44, 0]}>
        <cylinderGeometry args={[0.19, 0.25, 0.07, 48]} />
        <meshStandardMaterial color="#4b565b" metalness={0.65} roughness={0.22} />
      </mesh>

      <CaseBar position={[-3.28, 0.23, 0]} scale={[0.16, 0.3, 5.5]} />
      <CaseBar position={[3.28, 0.23, 0]} scale={[0.16, 0.3, 5.5]} />
      <CaseBar position={[0, 0.23, 2.72]} scale={[6.42, 0.3, 0.16]} />
      <CaseBar position={[0, 0.23, -2.72]} scale={[6.42, 0.3, 0.16]} />

      <Disc discRef={discRef} />

      <group ref={lidRef} position={[0, 0.28, -2.82]}>
        <RoundedBox args={[6.76, 0.15, 5.68]} radius={0.1} smoothness={5} position={[0, 0, 2.84]} castShadow>
          <PlasticMaterial opacity={0.27} />
          <Edges color="#d9f2f4" transparent opacity={0.55} />
        </RoundedBox>
        <CaseBar position={[-3.24, 0.08, 2.84]} scale={[0.17, 0.25, 5.43]} />
        <CaseBar position={[3.24, 0.08, 2.84]} scale={[0.17, 0.25, 5.43]} />
        <CaseBar position={[0, 0.08, 5.52]} scale={[6.35, 0.25, 0.17]} />
        <mesh position={[0, -0.06, 2.85]}>
          <planeGeometry args={[5.72, 4.72]} />
          <meshPhysicalMaterial color="#eef8f7" transparent opacity={0.035} roughness={0.42} side={2} />
        </mesh>
      </group>

      {[-2.45, 2.45].map((x) => (
        <group key={x} position={[x, 0.28, -2.85]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.13, 0.13, 0.55, 32]} />
            <meshPhysicalMaterial color="#d9edef" transmission={0.7} roughness={0.08} transparent opacity={0.66} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.055, 0.055, 0.65, 24]} />
            <meshStandardMaterial color="#7c8b8e" metalness={0.8} roughness={0.18} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
