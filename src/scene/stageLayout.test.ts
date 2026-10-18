import { describe, expect, it } from 'vitest'
import { getStagePose, renderDpr } from './stageLayout'
import { Euler, PerspectiveCamera, Vector3 } from 'three'

describe('stable full-viewport scene', () => {
  it('fits the whole case inside a narrow sidebar without distorting its proportions', () => {
    const pose = getStagePose(1440, 900, 16, 10, { left: 1100, top: 300, width: 300, height: 260 }, false)
    expect(pose.scale * 8.8).toBeLessThanOrEqual(300 / 1440 * 16)
    expect(pose.scale * 7).toBeLessThanOrEqual(260 / 900 * 10)
    expect(pose.x).toBeGreaterThan(0)
  })

  it('lowers the enlarged case and fits portrait and landscape viewports', () => {
    for (const [width, height] of [[16, 9], [6, 12]]) {
      const pose = getStagePose(1440, 900, width, height, null, true)
      expect(pose.x).toBe(0)
      expect(pose.y).toBeCloseTo(-height * 0.13)
      expect(pose.scale * 8.8).toBeLessThan(width)
      expect(pose.scale * 7).toBeLessThan(height)
    }
  })

  it('keeps the lid inside the frame throughout opening in fullscreen aspect ratios', () => {
    for (const [width, height] of [[1920, 1080], [1440, 900], [2560, 1080], [390, 844]]) {
      const camera = new PerspectiveCamera(38, width / height, 0.1, 50)
      camera.position.set(0, 5.3, 9.2)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      const worldHeight = 2 * camera.position.length() * Math.tan(19 * Math.PI / 180)
      const pose = getStagePose(width, height, worldHeight * width / height, worldHeight, null, true)
      const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
      for (let step = 0; step <= 20; step++) {
        for (const x of [-3.5, 3.5]) for (const z of [0, 5.8]) {
          const point = new Vector3(x, 0.2, z)
            .applyEuler(new Euler(-1.42 * step / 20, 0, 0))
            .add(new Vector3(0, 0.28, -2.82))
            .applyEuler(new Euler(-0.19, -0.12, -0.035))
            .multiplyScalar(pose.scale)
            .addScaledVector(up, pose.y)
            .project(camera)
          expect(Math.abs(point.x)).toBeLessThan(0.96)
          expect(Math.abs(point.y)).toBeLessThan(0.96)
        }
      }
    }
  })

  it('caps rendered pixels on high-resolution fullscreen displays', () => {
    expect(3840 * 2160 * renderDpr(3840, 2160, 2) ** 2).toBeLessThanOrEqual(1_200_001)
    expect(renderDpr(320, 600, 1)).toBe(1)
  })
})
