// The demo booking page and its manage link: always sample data in the visitor's own browser.
import { DemoStore } from '@/components/booking/DemoStore'
import { DEMO_HANDLE } from '@/data/guest-store'
import { BookingPage } from './BookingPage'
import { ManageBooking } from './ManageBooking'

export function DemoBooking() {
  return <DemoStore><BookingPage handle={DEMO_HANDLE} /></DemoStore>
}

export function DemoManage() {
  return <DemoStore><ManageBooking /></DemoStore>
}
