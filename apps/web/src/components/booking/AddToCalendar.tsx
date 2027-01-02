import { useId } from 'react'
import { CalendarPlus, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { googleCalendarUrl, icsFile, type CalendarEvent } from '@/lib/ics'
import { cn } from '@/lib/utils'

/** Put a booking in the guest's own calendar: Google by link, any other (Apple, Outlook) by file. */
export function AddToCalendar({ event, className }: { event: CalendarEvent; className?: string }) {
  const hint = useId()
  function download() {
    const url = URL.createObjectURL(new Blob([icsFile(event)], { type: 'text/calendar' }))
    Object.assign(document.createElement('a'), { href: url, download: 'avasara-booking.ics' }).click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      <Button variant="outline" asChild>
        <a href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" className="text-ink no-underline"><CalendarPlus className="size-4" aria-hidden="true" />Add to Google Calendar</a>
      </Button>
      <Button variant="outline" onClick={download} aria-describedby={hint}><Download className="size-4" aria-hidden="true" />Other calendars</Button>
      {/* The file also asks for a reminder an hour before. Not promised: some calendars ignore that. */}
      <p id={hint} className="w-full text-[13px] text-muted-foreground">Other calendars: for Apple or Outlook.</p>
    </div>
  )
}
