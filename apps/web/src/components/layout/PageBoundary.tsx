import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

/** A page that crashes shows this instead of a blank screen. Going to another page clears it. */
export class PageBoundary extends Component<{ at: string; children: ReactNode }, { broken: boolean; at: string }> {
  state = { broken: false, at: this.props.at }
  static getDerivedStateFromError() { return { broken: true } }
  static getDerivedStateFromProps(props: { at: string }, state: { at: string }) {
    return props.at === state.at ? null : { broken: false, at: props.at }
  }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <main role="alert" className="flex min-h-svh flex-col items-center justify-center px-5 text-center">
        <h1 className="text-3xl">This page hit a problem</h1>
        <p className="mt-2 max-w-sm text-muted-foreground">Nothing you saved is lost. Reload to try again.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button variant="action" onClick={() => window.location.reload()}>Reload page</Button>
          <Button variant="outline" asChild><a href={import.meta.env.BASE_URL} className="text-ink no-underline">Go to the home page</a></Button>
        </div>
      </main>
    )
  }
}
