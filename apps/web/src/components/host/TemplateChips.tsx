import { MEETING_TEMPLATES, type MeetingTemplate } from '@/lib/meeting-templates'

/** "Start from": fills the meeting form with one tap. */
export function TemplateChips({ onPick }: { onPick: (t: MeetingTemplate) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[14px] font-medium">Start from <span className="font-normal text-muted-foreground">(optional, change anything after)</span></legend>
      <div className="flex flex-wrap gap-2">
        {MEETING_TEMPLATES.map((t) => (
          <button key={t.title} type="button" onClick={() => onPick(t)} className="rounded-full border border-dashed border-line-strong px-3.5 py-1.5 text-[14px] transition-colors hover:border-gold pointer-coarse:py-2.5">
            {t.title}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
