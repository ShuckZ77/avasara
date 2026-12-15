import { Monitor, Moon, Sun } from 'lucide-react'
import { Tip } from '@/components/ui/tip'
import { cn } from '@/lib/utils'
import { setThemePref, useTheme, type ThemePref } from '@/lib/theme'
import { track } from '@/lib/analytics'

function choose(theme: ThemePref) {
  setThemePref(theme)
  track('theme_changed', { theme })
}

const options: { value: ThemePref; label: string; tip: string; Icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', tip: 'Light theme', Icon: Sun },
  { value: 'dark', label: 'Dark', tip: 'Dark theme', Icon: Moon },
  { value: 'system', label: 'System', tip: 'Same as your device', Icon: Monitor },
]

/** Light / Dark / System switch. Remembers the choice on this device. */
export function ThemeToggle({ className }: { className?: string }) {
  const { pref } = useTheme()
  const current = options.find((o) => o.value === pref) ?? options[2]
  const next = options[(options.indexOf(current) + 1) % options.length]
  return (
    <>
      {/* Phones: one button that cycles Light -> Dark -> System, to save header space. */}
      <button
        type="button"
        onClick={() => choose(next.value)}
        aria-label={`Theme: ${current.label}. Switch to ${next.label}`}
        title={`Theme: ${current.label}`}
        className={cn('grid size-9 pointer-coarse:size-10 place-items-center rounded-[10px] border border-line-strong text-ink sm:hidden', className)}
      >
        <current.Icon className="size-4" strokeWidth={1.5} />
      </button>
      <div role="group" aria-label="Colour theme" className={cn('hidden rounded-[10px] border border-line-strong p-0.5 sm:inline-flex', className)}>
        {options.map(({ value, label, tip, Icon }) => {
          const on = pref === value
          return (
            <Tip key={value} text={tip}>
            <button
              type="button"
              aria-pressed={on}
              aria-label={label}
              onClick={() => choose(value)}
              className={cn(
                'grid size-8 pointer-coarse:size-10 place-items-center rounded-[8px] text-muted-foreground transition-colors duration-150',
                on ? 'bg-action-tint text-ink' : 'hover:text-ink',
              )}
            >
              <Icon className="size-4" strokeWidth={1.5} />
            </button>
            </Tip>
          )
        })}
      </div>
    </>
  )
}
