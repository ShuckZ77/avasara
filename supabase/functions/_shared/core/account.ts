/** Why an account can't be deleted yet: its guests would be left with a link that no longer works (AVA-2008). */
export const notOverMessage = (n: number) => (n === 1
  ? 'You have 1 meeting that is not over. Cancel it in Bookings first, or wait until it is over.'
  : `You have ${n} meetings that are not over. Cancel them in Bookings first, or wait until they are over.`)
