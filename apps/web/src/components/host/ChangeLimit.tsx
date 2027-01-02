import type { FC } from 'react'
import type { RowProps } from '@/lib/meeting-form'

/** Until when guests may move or cancel (core/changes.ts), first in "Booking rules". Nothing to see until it is here. */
export const ChangeLimit: FC<Pick<RowProps, 'v' | 'set'>> = () => null
