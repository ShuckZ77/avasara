import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// Lazy pages and the store load asynchronously; give findBy* a little more room on busy machines.
configure({ asyncUtilTimeout: 4000 })
afterEach(() => cleanup())

if (typeof window !== 'undefined') {
// jsdom has no matchMedia; the theme switcher uses it to follow the system setting.
// https://developer.mozilla.org/docs/Web/API/Window/matchMedia
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

// jsdom does not implement scrolling.
window.scrollTo = () => {}
Element.prototype.scrollIntoView = () => {}
// jsdom has <dialog> but not its methods. https://developer.mozilla.org/docs/Web/API/HTMLDialogElement/showModal
HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () { this.open = false }
}
