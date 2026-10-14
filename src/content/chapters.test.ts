import { describe, expect, it } from 'vitest'
import { chapters } from './chapters'

describe('chapter catalogue', () => {
  it('provides three distinct complete chapters with replaceable local artwork', () => {
    expect(chapters.map((chapter) => chapter.title)).toEqual([
      '兰花草',
      '鹿港小镇',
      '乡愁',
    ])
    expect(new Set(chapters.map((chapter) => chapter.accent)).size).toBe(3)

    for (const chapter of chapters) {
      expect(chapter.sections.length).toBeGreaterThanOrEqual(4)
      expect(chapter.artwork).toMatch(/^\/artwork\/.+\.svg$/)
      expect(chapter.description.length).toBeGreaterThan(20)
      expect(chapter.sections.every((section) => section.body.length > 30)).toBe(true)
    }
  })
})
