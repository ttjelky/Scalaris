import { describe, it, expect } from 'vitest'
import { parseApiError } from './apiErrors'
import { mapActivityErrors } from './formErrors'

const error = (status, data) => ({ response: { status, data } })

describe('server explanations', () => {
  it('shows the Ukrainian reason instead of a generic phrase', () => {
    expect(parseApiError(error(403, { detail: 'Усі місця вже зайняті.' })).generalError).toBe('Усі місця вже зайняті.')
  })

  it('does not call a taken name a taken email', () => {
    const { fieldErrors } = parseApiError(error(400, { username: ['A user with that username already exists.'] }))
    expect(fieldErrors.username).toBe('Це імʼя вже зайняте.')
  })

  it('does not show an unknown English message', () => {
    expect(parseApiError(error(400, { detail: 'Weird thing' }), { fallback: 'Ой' }).generalError).toBe('Ой')
  })

  it('explains a throttled activity form', () => {
    expect(mapActivityErrors(error(429, { detail: 'Request was throttled.' })).general).toMatch(/Забагато спроб/)
  })
})
