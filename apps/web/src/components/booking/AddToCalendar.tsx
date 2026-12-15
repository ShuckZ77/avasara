import { CalendarPlus, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { googleCalendarUrl, icsFile, type CalendarEvent } from '@/lib/ics'
import { cn } from '@/lib/utils'

/** Put a booking in the guest's own calendar: Google by link, any other (Apple, Outlook) by file. */
export function AddToCalendar({ event, className }: { event: CalendarEvent; className?: string }) {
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
      <Button variant="outline" onClick={download}><Download className="size-4" aria-hidden="true" />Download invite (.ics)</Button>
    </div>
  )
}
