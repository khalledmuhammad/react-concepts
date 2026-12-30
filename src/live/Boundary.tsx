import { Component, type ReactNode } from 'react'

interface Props {
  onError: (error: Error) => void
  children?: ReactNode
}

/** Keeps a crash inside the live root and hands the error to the panel around it. */
export class Boundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error) {
    this.props.onError(error)
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
