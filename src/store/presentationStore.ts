import { create } from 'zustand'
import { chapters } from '../content/chapters'
import { wrapIndex } from '../lib/navigation'

export interface PresentationSnapshot {
  currentDiscIndex: number
  pendingDiscIndex: number | null
  currentSectionIndex: number
  isAnimating: boolean
  sceneAvailable: boolean
}

interface PresentationActions {
  requestDisc: (index: number, reducedMotion?: boolean) => boolean
  commitPendingDisc: () => void
  finishTransition: () => void
  selectSection: (index: number) => void
  stepSection: (delta: -1 | 1) => void
  disableScene: () => void
}

export type PresentationStore = PresentationSnapshot & PresentationActions

export const initialPresentationState: PresentationSnapshot = {
  currentDiscIndex: 0,
  pendingDiscIndex: null,
  currentSectionIndex: 0,
  isAnimating: false,
  sceneAvailable: true,
}

export const usePresentationStore = create<PresentationStore>((set, get) => ({
  ...initialPresentationState,
  requestDisc: (index, reducedMotion = false) => {
    const state = get()
    if (
      index < 0 ||
      index >= chapters.length ||
      index === state.currentDiscIndex ||
      state.isAnimating
    ) return false

    if (reducedMotion || !state.sceneAvailable) {
      set({
        currentDiscIndex: index,
        pendingDiscIndex: null,
        currentSectionIndex: 0,
        isAnimating: false,
      })
      return true
    }

    set({ pendingDiscIndex: index, isAnimating: true })
    return true
  },
  commitPendingDisc: () => {
    const pendingDiscIndex = get().pendingDiscIndex
    if (pendingDiscIndex === null) return
    set({
      currentDiscIndex: pendingDiscIndex,
      currentSectionIndex: 0,
      pendingDiscIndex: null,
    })
  },
  finishTransition: () => set({ pendingDiscIndex: null, isAnimating: false }),
  selectSection: (index) => {
    const sectionCount = chapters[get().currentDiscIndex].sections.length
    set({ currentSectionIndex: wrapIndex(index, sectionCount) })
  },
  stepSection: (delta) => {
    const state = get()
    const sectionCount = chapters[state.currentDiscIndex].sections.length
    set({ currentSectionIndex: wrapIndex(state.currentSectionIndex + delta, sectionCount) })
  },
  disableScene: () => {
    const state = get()
    if (state.pendingDiscIndex !== null) {
      set({
        sceneAvailable: false,
        currentDiscIndex: state.pendingDiscIndex,
        pendingDiscIndex: null,
        currentSectionIndex: 0,
        isAnimating: false,
      })
      return
    }
    set({ sceneAvailable: false, pendingDiscIndex: null, isAnimating: false })
  },
}))
