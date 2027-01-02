import { useState } from 'react'
import { Mail, Video } from 'lucide-react'
import { zonedToUtc } from '@core/tz.ts'
import { DayStrip } from '@/components/booking/DayStrip'
import { SlotPicker } from '@/components/booking/SlotPicker'
import { LogoMark } from '@/components/brand/Logo'
import { noonOf, timeFormatter } from '@/lib/format'
import { DEMO_GUEST, DEMO_HOST, initialsOf } from '@/lib/personas'
import { PRIYA, sceneDay, type SceneDay } from '@/lib/sample-host'

/**
 * The front page's story: one booking in three pictures (the chat, the guest's pick, the host's Google Calendar), all
 * about the same moment. Pictures only: nothing here can be clicked; the card at the top of the page is the live one.
 */
const TZ = PRIYA.timeZone

const person = (name: string) => (
  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-action-tint text-[13px] font-semibold">{initialsOf(name)}</span>
)
const at = 'mt-1 text-right text-[12px] text-muted-foreground'

type Clock = (hhmm: string) => string

function Chat({ when, clock }: { when: string; clock: Clock }) {
  return (
    <div className="rounded-2xl border border-line bg-surface">
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
        {person(DEMO_GUEST.name)}
        <p className="truncate text-[15px] font-semibold">{DEMO_GUEST.name}</p>
      </div>
      <div className="grid gap-2 p-4 text-[14px] leading-snug">
        <div className="max-w-[85%] justify-self-start rounded-2xl rounded-tl-sm border border-line bg-paper px-3 py-2">
          When can we talk?
          <p className={at}>{clock('20:40')}</p>
        </div>
        <div className="max-w-[90%] justify-self-end rounded-2xl rounded-tr-sm bg-action-tint p-2">
          <div className="flex items-center gap-2.5 rounded-xl bg-surface p-2.5">
            <LogoMark className="size-9" />
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold">Book a time with {DEMO_HOST.short}</p>
              <p className="text-[12.5px] text-muted-foreground">Pick a time that suits you.</p>
            </div>
          </div>
          <p className="px-1 pt-2">Of course. Here is my link.</p>
          <p className={`${at} px-1`}>{clock('20:41')}</p>
        </div>
        <div className="max-w-[85%] justify-self-start rounded-2xl rounded-tl-sm border border-line bg-paper px-3 py-2">
          Done. {when}.
          <p className={at}>{clock('20:43')}</p>
        </div>
      </div>
    </div>
  )
}

function Pick({ day }: { day: SceneDay }) {
  const fmt = (o: Intl.DateTimeFormatOptions, date: string) => new Intl.DateTimeFormat(undefined, { ...o, timeZone: TZ }).format(noonOf(date, TZ))
  return (
    <div inert className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center gap-2.5">
        {person(DEMO_HOST.name)}
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">{DEMO_HOST.name}</p>
          <p className="truncate text-[13px] text-muted-foreground">30-min intro call · Google Meet</p>
        </div>
      </div>
      <DayStrip className="mt-4" active={1} onSelect={() => {}} days={day.days.map((d) => ({
        date: d.date, count: d.slots.length, dayNum: Number(d.date.slice(8)), label: fmt({ weekday: 'short' }, d.date), long: '',
      }))} />
      <div className="mt-4"><SlotPicker slots={day.days[1].slots} timeZone={TZ} picked={day.start} onPick={() => {}} /></div>
      <p className="mt-4 rounded-lg bg-action py-3 text-center font-medium text-on-action">Book {timeFormatter(TZ).format(day.start)}</p>
    </div>
  )
}

/** Hour lines 68 px apart, from 10 to 12. */
const HOUR = 68
const block = 'absolute right-2 left-16 overflow-hidden rounded-lg px-2.5 text-[13px] leading-snug'

function Calendar({ day, when }: { day: SceneDay; when: string }) {
  const fmt = timeFormatter(TZ)
  const end = new Date(day.start.getTime() + 30 * 60_000)
  const hour = new Intl.DateTimeFormat(undefined, { hour: 'numeric', timeZone: TZ })
  const name = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, { ...o, timeZone: TZ }).format(day.start)
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-end justify-between border-b border-line px-4 py-3">
        <p className="leading-none">
          <span className="block text-[12.5px] font-medium text-muted-foreground">{name({ weekday: 'short' })}</span>
          <span className="tabular mt-1 block text-[26px] font-semibold">{Number(day.date.slice(8))}</span>
        </p>
        <p className="text-[13px] text-muted-foreground">{name({ month: 'long', year: 'numeric' })}</p>
      </div>
      <div className="relative my-3" style={{ height: 2 * HOUR + 8 }}>
        {['10:00', '11:00', '12:00'].map((time, i) => (
          <div key={time} className="absolute inset-x-0 flex items-center gap-2 pl-4" style={{ top: i * HOUR, height: 8 }}>
            <span className="tabular w-10 shrink-0 text-[12px] whitespace-nowrap text-muted-foreground">{hour.format(zonedToUtc(day.date, time, TZ))}</span>
            <span className="h-px flex-1 bg-line" />
          </div>
        ))}
        <p className={`${block} flex items-center bg-action font-semibold text-on-action`} style={{ top: HOUR / 2 + 5, height: HOUR / 2 - 2 }}>
          <span className="truncate">Intro call with {DEMO_GUEST.short}</span>
        </p>
        <p className={`${block} border border-line-strong bg-paper pt-2 text-muted-foreground`} style={{ top: HOUR + 5, height: HOUR - 2 }}>
          Your own meeting
        </p>
      </div>
      <div className="grid gap-2.5 border-t border-line p-4 text-[14px]">
        <div>
          <p className="font-semibold">Intro call: {DEMO_HOST.name} and {DEMO_GUEST.name}</p>
          <p className="tabular mt-0.5 text-[13px] text-muted-foreground">{when} to {fmt.format(end)}</p>
        </div>
        <p className="flex items-center gap-2"><Video className="size-4 shrink-0 text-accent-ink" strokeWidth={1.5} />Join with Google Meet</p>
        <p className="flex items-center gap-2"><Mail className="size-4 shrink-0 text-accent-ink" strokeWidth={1.5} />{DEMO_GUEST.short} has the invite by email</p>
      </div>
    </div>
  )
}

export function Scenes() {
  const [day] = useState(() => sceneDay(new Date()))
  const when = `${new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: TZ }).format(day.start)}, ${timeFormatter(TZ).format(day.start)}`
  // Every time in the pictures follows the visitor's own style (8:41 PM, 8:41 pm, 20:41).
  const clock: Clock = (hhmm) => timeFormatter(TZ).format(zonedToUtc(day.date, hhmm, TZ))
  const scenes = [
    {
      who: 'You', tag: 'set up once', time: clock('20:41'), title: 'Send one link',
      body: 'Connect Google and choose your hours. Then send the link in a WhatsApp chat, or put it on your profile and in your email signature.',
      label: `Example: a WhatsApp chat. ${DEMO_HOST.short} sends ${DEMO_GUEST.short} a booking link, and ${DEMO_GUEST.short} answers: Done. ${when}.`,
      picture: <Chat when={when} clock={clock} />,
    },
    {
      who: 'They', tag: 'book in seconds', time: clock('20:42'), title: 'Pick a time',
      body: 'No app and no account. They see only the times you are free, in their own time zone, and can move it themselves if plans change.',
      label: `Example: ${DEMO_GUEST.short} picks a time, ${when}, on ${DEMO_HOST.short}’s booking page.`,
      picture: <Pick day={day} />,
    },
    {
      who: 'You', tag: 'nothing left to do', time: clock('20:43'), title: 'Find it in your calendar',
      body: 'Your own Google Calendar. The hour you were already busy was never offered: we see when you are busy. Never why.',
      label: `Example: the meeting in ${DEMO_HOST.short}’s Google Calendar, ${when}, with a Google Meet link. ${DEMO_GUEST.short} has the invite by email.`,
      picture: <Calendar day={day} when={when} />,
    },
  ]
  return (
    <ol className="grid gap-y-14 xl:grid-cols-[1fr_1.05fr_1.15fr] xl:gap-x-8 xl:gap-y-0">
      {scenes.map(({ who, tag, time, title, body, label, picture }) => (
        <li key={title} className="rise grid items-start gap-5 border-t border-gold pt-4 sm:grid-cols-[1fr_1.2fr] sm:gap-6 xl:row-span-2 xl:grid-cols-1 xl:grid-rows-subgrid xl:gap-6">
          <div>
            <p className="flex items-baseline gap-2 text-[13px] text-gold-ink">
              <span className="font-heading text-2xl text-accent-ink">{who}</span>{tag}<span className="tabular ml-auto font-medium">{time}</span>
            </p>
            <h3 className="mt-2 text-[20px]">{title}</h3>
            <p className="mt-2 leading-relaxed text-pretty text-muted-foreground">{body}</p>
          </div>
          <figure aria-label={label} className="min-w-0"><div aria-hidden="true">{picture}</div></figure>
        </li>
      ))}
    </ol>
  )
}
