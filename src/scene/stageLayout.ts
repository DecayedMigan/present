export interface StageRect {
  left: number
  top: number
  width: number
  height: number
}

export function renderDpr(width: number, height: number, deviceDpr: number): number {
  return Math.min(deviceDpr, 1.25, Math.sqrt(1_200_000 / Math.max(1, width * height)))
}

export function getStagePose(
  screenWidth: number,
  screenHeight: number,
  worldWidth: number,
  worldHeight: number,
  anchor: StageRect | null,
  expanded: boolean,
) {
  if (expanded || !anchor) {
    // The open lid extends above the spindle. Reserve headroom for the full
    // hinge arc rather than fitting only the closed case around the origin.
    return { x: 0, y: -worldHeight * 0.13, scale: Math.min(worldWidth / 11, worldHeight / 11) }
  }
  return {
    x: ((anchor.left + anchor.width / 2) / screenWidth - 0.5) * worldWidth,
    y: (0.5 - (anchor.top + anchor.height / 2) / screenHeight) * worldHeight,
    scale: Math.min(anchor.width / screenWidth * worldWidth / 8.8, anchor.height / screenHeight * worldHeight / 7),
  }
}
