import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { initialPresentationState, usePresentationStore } from './store/presentationStore'

vi.mock('./scene/SceneStage', () => ({
  SceneStage: ({ isPlaying }: { isPlaying: boolean }) => <div data-testid="scene-stage" data-playing={isPlaying} aria-hidden="true" />,
}))

beforeEach(() => {
  usePresentationStore.setState(initialPresentationState)
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  })
})

describe('presentation interface', () => {
  it('keeps semantic chapter content visible alongside the WebGL stage', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: '鹿港小镇' })).toBeVisible()
    expect(screen.getByText('Industrialization pulls people from home')).toBeVisible()
    const article = screen.getByRole('article')
    expect(within(article).queryByRole('heading', { name: '鹿港小镇' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: '当前唱片的三维展台' })).getByRole('heading', { name: '鹿港小镇' })).toBeVisible()
    expect(screen.getByTestId('scene-stage')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /选择兰花草/ })).toBeEnabled()
  })

  it('requests a disc from its selector and shows the committed chapter', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /选择兰花草/ }))

    expect(usePresentationStore.getState()).toMatchObject({
      pendingDiscIndex: 1,
      isAnimating: true,
    })
    expect(screen.getByRole('region', { name: '当前唱片的三维展台' })).toHaveClass('is-expanded')
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(document.querySelector('.presentation-ui')).toHaveAttribute('inert')

    act(() => usePresentationStore.getState().commitPendingDisc())
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()

    act(() => {
      usePresentationStore.getState().commitPendingDisc()
      usePresentationStore.getState().finishTransition()
    })
    expect(screen.getByRole('heading', { name: '兰花草' })).toBeVisible()
    expect(screen.getByRole('region', { name: '当前唱片的三维展台' })).not.toHaveClass('is-expanded')
    expect(screen.getByText('Campus folk songs under martial law')).toBeVisible()
    expect(screen.getByRole('button', { name: '暂停《兰花草》' })).toBeVisible()
  })

  it('supports section keyboard navigation without trapping unrelated keys', () => {
    render(<App />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByText('Unable to stay, unable to return')).toBeVisible()

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByText('Industrialization pulls people from home')).toBeVisible()
  })

  it('exposes a fullscreen presentation control', () => {
    const requestFullscreen = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /全屏演示/ }))
    expect(requestFullscreen).toHaveBeenCalledOnce()
  })

  it('offers one clear audio control and passes playback state to the disc', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '播放《鹿港小镇》' }))

    expect(play).toHaveBeenCalledOnce()
    expect(screen.getByTestId('scene-stage')).toHaveAttribute('data-playing', 'true')
    expect(screen.queryByText(/OBJECT|COMPACT DISC|COLLECTION|换碟/)).not.toBeInTheDocument()
  })
})
