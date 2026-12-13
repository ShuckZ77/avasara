import { toast } from 'sonner'
import { Toaster } from '@/components/ui/sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'

export function Login() {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full flex-1 max-w-md px-5 py-16">
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-2xl">Sign in</CardTitle>
            <CardDescription>
              Use the Google account whose calendar guests should book into.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Google sign-in is wired up on Day 2 (docs/tasks/day-02.md). */}
            <Button
              className="w-full"
              size="lg"
              onClick={() => toast('Google sign-in is not connected yet.', { description: 'It arrives on Day 2.' })}
            >
              Continue with Google
            </Button>
            <p className="mt-4 text-[13px] text-muted-foreground">
              We only read when you are busy and add the meetings guests book.
            </p>
          </CardContent>
        </Card>
      </main>
      <SiteFooter />
      {/* Toasts are only used here so far; the library loads with this page only. */}
      <Toaster position="bottom-center" />
    </div>
  )
}
