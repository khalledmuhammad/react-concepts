import { Component, type ReactNode } from 'react'

interface Props {
  title: string
  children: ReactNode
}

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="glass m-4 rounded-xl p-5">
        <p className="font-medium text-remove">{this.props.title}</p>
        <p className="mt-1 font-mono text-sm text-muted">{this.state.error.message}</p>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          className="mt-4 rounded-md border border-line bg-glass-strong px-3 py-1.5 text-sm"
        >
          Try again
        </button>
      </div>
    )
  }
}
