import { Component, type ErrorInfo, type ReactNode } from 'react'
import { usePresentationStore } from '../store/presentationStore'

interface SceneErrorBoundaryProps {
  children: ReactNode
}

interface SceneErrorBoundaryState {
  failed: boolean
}

export class SceneErrorBoundary extends Component<SceneErrorBoundaryProps, SceneErrorBoundaryState> {
  state: SceneErrorBoundaryState = { failed: false }

  static getDerivedStateFromError(): SceneErrorBoundaryState {
    return { failed: true }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    usePresentationStore.getState().disableScene()
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="webgl-fallback" role="status">
          三维场景暂不可用，演示内容与换碟导航仍可继续使用。
        </div>
      )
    }
    return this.props.children
  }
}
