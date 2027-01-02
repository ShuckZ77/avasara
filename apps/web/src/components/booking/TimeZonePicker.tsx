import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { zoneCity, zoneLongName } from '@/lib/format'

/** All IANA zones the browser knows (Intl.supportedValuesOf, ES2022). */
function allZones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch {
    return ['Asia/Kolkata', 'America/New_York', 'Europe/London', 'Asia/Dubai', 'Asia/Singapore', 'Australia/Sydney']
  }
}

/** Cities and countries people type that are not in the zone's own name. Not every city: just the likely ones. */
const ALSO: Record<string, string> = {
  'Asia/Kolkata': 'India IST Calcutta Mumbai Bombay New Delhi Bengaluru Bangalore Chennai Madras Hyderabad Pune Ahmedabad Jaipur Surat Lucknow Nagpur Indore Bhopal Patna Chandigarh Kochi Goa',
  'Asia/Dubai': 'UAE Abu Dhabi Sharjah',
  'Asia/Riyadh': 'Saudi Arabia Jeddah',
  'Asia/Kathmandu': 'Katmandu Nepal',
  'Asia/Shanghai': 'China Beijing Shenzhen',
  'Europe/London': 'UK England Scotland Manchester Birmingham Edinburgh',
  'Europe/Berlin': 'Germany Munich Frankfurt Hamburg',
  'America/New_York': 'USA Boston Washington Philadelphia Atlanta Miami',
  'America/Chicago': 'USA Dallas Houston Austin',
  'America/Los_Angeles': 'USA San Francisco San Jose San Diego Seattle Las Vegas',
  'America/Toronto': 'Canada Ottawa Montreal',
  'Australia/Sydney': 'Canberra',
}
/** Shown first, after the current zone. */
const USUAL = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York']
/** Browsers report some zones under an old or a new name: treat both as one. */
const RENAMED: Record<string, string> = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu' }
const modern = (tz: string) => RENAMED[tz] ?? tz
const searchText = (tz: string) => `${tz} ${zoneCity(tz)} ${ALSO[tz] ?? ''}`.replace(/_/g, ' ').toLowerCase()

/** City search for the guest's time zone: default comes from the device, this is the one-click override. */
export function TimeZonePicker({ open, onOpenChange, value, onChange }: { open: boolean; onOpenChange: (o: boolean) => void; value: string; onChange: (tz: string) => void }) {
  const [q, setQ] = useState('')
  const zones = useMemo(() => [...new Set([value, ...USUAL, ...allZones()].map(modern))], [value])
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/\s+/g, ' ')
    return zones.filter((z) => searchText(z).includes(needle)).slice(0, 60)
  }, [q, zones])

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setQ('') }}>
      <DialogContent className="max-w-md gap-3">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">Change time zone</DialogTitle>
          <DialogDescription>Search for your city. Times on this page will update.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mumbai, Dubai, New York…" aria-label="Search time zones" className="pl-9" />
        </div>
        <ZoneList results={results} value={value} onPick={(z) => { onChange(z); onOpenChange(false); setQ('') }} />
      </DialogContent>
    </Dialog>
  )
}

/** Mounted only while the dialog is open, so "now" is read once per opening (not on every render). */
function ZoneList({ results, value, onPick }: { results: string[]; value: string; onPick: (tz: string) => void }) {
  const [now] = useState(() => new Date())
  return (
    <ul role="listbox" aria-label="Time zones" className="max-h-72 overflow-y-auto rounded-[10px] border border-line">
      {results.length === 0 && <li className="p-3 text-sm text-muted-foreground">No match. Try a nearby big city.</li>}
      {results.map((z) => {
        const on = z === modern(value)
        const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: z }).format(now)
        return (
          <li key={z} role="option" aria-selected={on}>
            <button
              type="button"
              onClick={() => onPick(z)}
              className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-action-tint', on && 'bg-action-tint font-semibold')}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{zoneCity(z)}</span>
                <span className="block truncate text-[12px] text-muted-foreground">{z.split('/')[0]} · {zoneLongName(z, now)}</span>
              </span>
              <span className="tabular text-[13px] text-muted-foreground">{time}</span>
              {on && <Check className="size-4 text-accent-ink" aria-hidden="true" />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
