import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SceneErrorBoundary } from './SceneErrorBoundary'
import { initialPresentationState, usePresentationStore } from '../store/presentationStore'

function BrokenScene(): never {
  throw new Error('WebGL unavailable')
}

describe('SceneErrorBoundary', () => {
  beforeEach(() => {
    usePresentationStore.setState(initialPresentationState)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => vi.restoreAllMocks())

  it('keeps a readable fallback mounted and releases presentation state', () => {
    usePresentationStore.getState().requestDisc(1)
    render(
      <SceneErrorBoundary>
        <BrokenScene />
      </SceneErrorBoundary>,
    )

    expect(screen.getByText(/三维场景暂不可用/)).toBeVisible()
    expect(usePresentationStore.getState()).toMatchObject({
      sceneAvailable: false,
      currentDiscIndex: 1,
      isAnimating: false,
    })
  })
})
