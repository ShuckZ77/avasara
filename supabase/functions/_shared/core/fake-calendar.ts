import type { CalendarProvider, CreatedEvent, NewEvent } from './calendar.ts'
import type { TimeRange } from './types.ts'

/**
 * In-memory calendar for tests, local development and the sample-data booking page.
 * Created events become busy blocks, so a second booking of the same time is refused by the slot engine.
 */
export class FakeCalendar implements CalendarProvider {
  readonly id = 'fake' as const
  private events = new Map<string, NewEvent & { eventId: string }>()
  private busyBlocks: TimeRange[]

  constructor(busy: TimeRange[] = []) {
    this.busyBlocks = [...busy]
  }

  async freeBusy(range: TimeRange): Promise<TimeRange[]> {
    const all = [...this.busyBlocks, ...[...this.events.values()].map((e) => ({ start: e.start, end: e.end }))]
    return all
      .filter((b) => b.start < range.end && b.end > range.start)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
  }

  async createEvent(event: NewEvent): Promise<CreatedEvent> {
    const existing = [...this.events.values()].find((e) => e.bookingId === event.bookingId)
    const eventId = existing?.eventId ?? `fake-evt-${this.events.size + 1}`
    this.events.set(eventId, { ...event, eventId })
    const joinUrl = event.meeting === 'none' ? undefined : `https://meet.example.test/${event.bookingId}`
    return { eventId, joinUrl }
  }

  async cancelEvent(eventId: string): Promise<void> {
    this.events.delete(eventId)
  }
}
