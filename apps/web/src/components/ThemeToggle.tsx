import { Monitor, Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { setThemePref, useTheme, type ThemePref } from '@/lib/theme'

const options: { value: ThemePref; label: string; Icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
]

/** Light / Dark / System switch. Remembers the choice on this device. */
export function ThemeToggle({ className }: { className?: string }) {
  const { pref } = useTheme()
  return (
    <div role="radiogroup" aria-label="Colour theme" className={cn('inline-flex rounded-[10px] border border-line-strong p-0.5', className)}>
      {options.map(({ value, label, Icon }) => {
        const on = pref === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            onClick={() => setThemePref(value)}
            className={cn(
              'grid size-8 place-items-center rounded-[8px] text-muted-foreground transition-colors duration-150',
              on ? 'bg-action-tint text-ink' : 'hover:text-ink',
            )}
          >
            <Icon className="size-4" strokeWidth={1.5} />
          </button>
        )
      })}
    </div>
  )
}
