import { describe, it, expect } from 'vitest'
import en from './en'

const sources = import.meta.glob(['../**/*.{js,jsx}', '!../**/*.test.*', '!../i18n/**'], {
  query: '?raw', import: 'default', eager: true,
})

describe('English translations', () => {
  it('cover every t() string in the interface', () => {
    const missing = new Set()
    Object.values(sources).forEach((code) => {
      for (const [, , text] of code.matchAll(/\bt\(\s*(['"])((?:(?!\1).)+)\1/g)) {
        if (/[а-яіїєґ]/i.test(text) && !(text in en)) missing.add(text)
      }
    })
    expect([...missing]).toEqual([])
  })
})
