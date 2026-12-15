/* Avasara embed: puts a booking page on any website. Docs: /developers
 *
 *   Inside the page:  <div data-avasara="your-name"></div>
 *   In a pop-up:      <a href="https://.../u/your-name" data-avasara-popup="your-name">Book a time</a>
 *   Once, anywhere:   <script async src="https://.../embed.js"></script>
 *
 * Options on either element: data-meeting="intro-call" (open one meeting), data-theme="dark".
 * Events on document: "avasara:booked" with detail { meeting, start, end }. Never guest details.
 * No cookies, no tracking of the page it is on. */
(function () {
  'use strict'
  if (window.Avasara) return
  var script = document.currentScript
  var site = script ? new URL(script.src).origin : ''
  if (!site) return
  var NAME = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/
  var MEETING = /^[a-z0-9][a-z0-9-]{0,59}$/
  var frames = []

  function frame(name, el) {
    name = String(name || '').trim().toLowerCase()
    if (!NAME.test(name)) { console.warn('Avasara: "' + name + '" is not a valid link name'); return null }
    var q = ['src=website']
    var meeting = el && el.getAttribute('data-meeting')
    if (meeting && MEETING.test(meeting)) q.push('meeting=' + meeting)
    if (el && el.getAttribute('data-theme') === 'dark') q.push('theme=dark')
    var f = document.createElement('iframe')
    f.src = site + '/embed/' + name + '?' + q.join('&')
    f.title = 'Book a time'
    f.style.cssText = 'display:block;width:100%;height:640px;border:0;background:transparent'
    frames.push(f)
    return f
  }

  window.addEventListener('message', function (e) {
    var d = e.data
    if (e.origin !== site || !d || typeof d !== 'object') return
    var f = frames.filter(function (x) { return x.contentWindow === e.source })[0]
    if (!f) return
    if (d.avasara === 'height' && d.height > 0) f.style.height = Math.min(Math.max(Math.ceil(d.height), 200), 4000) + 'px'
    if (d.avasara === 'booked') document.dispatchEvent(new CustomEvent('avasara:booked', { detail: { meeting: d.meeting, start: d.start, end: d.end } }))
  })

  function open(name, el) {
    var f = frame(name, el)
    if (!f) return
    var box = document.createElement('dialog')
    box.setAttribute('aria-label', 'Book a time')
    box.style.cssText = 'width:min(960px,calc(100vw - 24px));max-width:none;max-height:calc(100dvh - 24px);margin:auto;padding:0;border:0;border-radius:16px;overflow:auto;background:' + (el && el.getAttribute('data-theme') === 'dark' ? '#16100F' : '#FFF8EE')
    var close = document.createElement('button')
    close.type = 'button'
    close.textContent = 'Close'
    close.style.cssText = 'position:sticky;top:8px;float:right;z-index:1;margin:8px;padding:8px 14px;min-height:40px;border:1px solid #8a7360;border-radius:10px;background:#fff;color:#2a1a14;font:500 15px system-ui,sans-serif;cursor:pointer'
    close.onclick = function () { box.close() }
    box.onclick = function (e) { if (e.target === box) box.close() }
    box.addEventListener('close', function () { frames.splice(frames.indexOf(f), 1); box.remove(); if (el && el.focus) el.focus() })
    box.append(close, f)
    document.body.append(box)
    box.showModal()
  }

  function start() {
    document.querySelectorAll('[data-avasara]:not([data-avasara-ready])').forEach(function (el) {
      el.setAttribute('data-avasara-ready', '')
      var f = frame(el.getAttribute('data-avasara'), el)
      if (f) { f.loading = 'lazy'; el.append(f) }
    })
  }
  // A real link underneath: without JavaScript, or with Ctrl or a middle click, it simply opens the booking page.
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-avasara-popup]')
    if (!el || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (typeof HTMLDialogElement === 'undefined') return
    e.preventDefault()
    open(el.getAttribute('data-avasara-popup'), el)
  })
  window.Avasara = { open: open, scan: start }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
