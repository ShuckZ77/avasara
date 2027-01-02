import { MapPin, Phone, Video } from 'lucide-react'
import { hostCalls, IN_PERSON } from '@core/model.ts'

/** How people meet, as a picture: a pin, a phone or a camera. */
export function PlaceIcon({ meeting }: { meeting: string }) {
  const Icon = meeting === IN_PERSON ? MapPin : hostCalls(meeting) ? Phone : Video
  return <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
}

/** Where to go, for someone who booked. "I come to you" has no digit or comma, so it gets no map link. */
export function Address({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      <p className="whitespace-pre-line wrap-anywhere">{text}</p>
      {/* https://developers.google.com/maps/documentation/urls/get-started#search-action */}
      {/[\d,]/.test(text) && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="tap font-medium">Open in Maps</a>}
    </div>
  )
}
