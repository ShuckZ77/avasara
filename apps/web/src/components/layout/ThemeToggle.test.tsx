import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { ThemeToggle } from './ThemeToggle'

describe('ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  it('defaults to System', () => {
    render(<ThemeToggle />)
    expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('switches to dark, remembers it, and back to light', () => {
    render(<ThemeToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('avasara-theme')).toBe('dark')
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Light' }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(localStorage.getItem('avasara-theme')).toBe('light')
  })

  it('System clears the saved choice', () => {
    localStorage.setItem('avasara-theme', 'dark')
    render(<ThemeToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'System' }))
    expect(localStorage.getItem('avasara-theme')).toBeNull()
  })
})

describe('ThemeToggle on phones', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  it('the compact button cycles Light -> Dark -> System', () => {
    render(<ThemeToggle />)
    const btn = () => screen.getByRole('button', { name: /^Theme:/ })
    expect(btn()).toHaveAccessibleName('Theme: System. Switch to Light')
    fireEvent.click(btn())
    expect(localStorage.getItem('avasara-theme')).toBe('light')
    fireEvent.click(btn())
    expect(document.documentElement).toHaveClass('dark')
    fireEvent.click(btn())
    expect(localStorage.getItem('avasara-theme')).toBeNull()
  })
})
