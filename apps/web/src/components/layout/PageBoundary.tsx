import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { failCode, pageFailed } from '@/lib/page-failed'
import { HelpLink } from './LoadError'

/** A page that crashes, or can't be fetched offline, shows this instead of a blank screen. Going to another page clears it.
 *  Offline there is no way out by button: both would only open the browser's own offline page. */
export class PageBoundary extends Component<{ at: string; children: ReactNode }, { broken: boolean; at: string; offline: boolean }> {
  state = { broken: false, at: this.props.at, offline: !navigator.onLine }
  private readonly connection = () => this.setState({ offline: !navigator.onLine })
  componentDidMount() { for (const e of ['online', 'offline']) window.addEventListener(e, this.connection) }
  componentWillUnmount() { for (const e of ['online', 'offline']) window.removeEventListener(e, this.connection) }
  componentDidCatch(error: unknown) { pageFailed(this.props.at, failCode(error)) }
  static getDerivedStateFromError() { return { broken: true } }
  static getDerivedStateFromProps(props: { at: string }, state: { at: string }) {
    return props.at === state.at ? null : { broken: false, at: props.at }
  }
  render() {
    if (!this.state.broken) return this.props.children
    const { offline } = this.state
    return (
      <main role="alert" className="flex min-h-svh flex-col items-center justify-center px-5 text-center">
        <h1 className="text-3xl">{offline ? "You're offline" : 'This page hit a problem'}</h1>
        <p className="mt-2 max-w-sm text-muted-foreground">{offline ? 'Reconnect, then reload this page.' : 'Nothing you saved is lost. Reload to try again.'}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button variant="action" disabled={offline} onClick={() => window.location.reload()}>Reload page</Button>
          {!offline && <Button variant="outline" asChild><a href={import.meta.env.BASE_URL} className="text-ink no-underline">Go to the home page</a></Button>}
        </div>
        {!offline && <p className="mt-5 text-[14px]"><HelpLink /></p>}
      </main>
    )
  }
}
