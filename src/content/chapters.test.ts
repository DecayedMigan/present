import { describe, expect, it } from 'vitest'
import { chapters } from './chapters'

describe('chapter catalogue', () => {
  it('provides three distinct complete chapters with local cover and audio assets', () => {
    expect(chapters.map((chapter) => chapter.title)).toEqual([
      '鹿港小镇',
      '兰花草',
      '乡愁',
    ])
    expect(new Set(chapters.map((chapter) => chapter.accent)).size).toBe(3)

    for (const chapter of chapters) {
      expect(chapter.sections.length).toBeGreaterThanOrEqual(4)
      expect(chapter.artwork).toMatch(/^\/artwork\/.+\.(jpg|webp)$/)
      expect(chapter.audio).toMatch(/^\/audio\/.+\.(mp3|mp4|m4a)$/)
      expect(chapter.sections.every((section) => section.body.length > 30)).toBe(true)
    }
  })
})
