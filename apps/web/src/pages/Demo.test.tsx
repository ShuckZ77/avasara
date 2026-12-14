import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { setStore } from '@/data/store'
import { SupabaseStore } from '@/data/supabase-store'
import { DemoBooking } from './Demo'

afterEach(() => setStore(null))

describe('Demo page', () => {
  it('works in cloud mode with the server unreachable: sample data in this browser, no network', async () => {
    const calls: string[] = []
    const offline = (async (u: RequestInfo | URL) => { calls.push(String(u)); throw new TypeError('Failed to fetch') }) as typeof fetch
    setStore(new SupabaseStore({ url: 'https://ref.supabase.co', key: 'sb_publishable_x' }, { fetch: offline, retryDelayMs: 1 }))
    render(
      <MemoryRouter initialEntries={['/demo']}>
        <Routes><Route path="/demo" element={<DemoBooking />} /></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('button', { name: /Intro call/ })).toBeInTheDocument()
    expect(screen.getByText(/with sample data/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument() // a way back from the demo
    expect(calls).toEqual([])
  })
})
