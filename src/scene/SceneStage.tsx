import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three'
import { SceneRig } from './SceneRig'

interface SceneStageProps {
  reducedMotion: boolean
  isPlaying: boolean
}

export function SceneStage({ reducedMotion, isPlaying }: SceneStageProps) {
  return (
    <div className="scene-canvas" role="img" aria-label="透明 CD 盒三维展示区">
      <Canvas
        shadows
        dpr={[1, 1.6]}
        camera={{ position: [0, 5.3, 9.2], fov: 38, near: 0.1, far: 50 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl, camera }) => {
          gl.toneMapping = ACESFilmicToneMapping
          gl.toneMappingExposure = 1.15
          gl.outputColorSpace = SRGBColorSpace
          camera.lookAt(0, -0.25, 0)
        }}
        fallback={<div className="webgl-fallback">三维场景暂不可用，演示内容仍可继续浏览。</div>}
      >
        <Suspense fallback={null}>
          <ambientLight intensity={0.45} />
          <directionalLight position={[4, 7, 5]} intensity={3.2} color="#fff8e9" castShadow shadow-mapSize={[1024, 1024]} />
          <pointLight position={[-4, 2, 2]} intensity={20} distance={12} color="#89c9d8" />
          <SceneRig reducedMotion={reducedMotion} isPlaying={isPlaying} />
          <ContactShadows position={[0, -1.03, 0]} opacity={0.5} scale={10} blur={2.8} far={4} color="#000000" />
          <Environment resolution={128}>
            <Lightformer form="rect" intensity={4} position={[0, 5, -2]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 3, 1]} color="#fffaf0" />
            <Lightformer form="rect" intensity={2} position={[-5, 1, 2]} rotation={[0, Math.PI / 2, 0]} scale={[4, 4, 1]} color="#9fd9e5" />
            <Lightformer form="ring" intensity={3} position={[4, 2, 3]} scale={2.5} color="#ffd2a6" />
          </Environment>
        </Suspense>
      </Canvas>
    </div>
  )
}
