import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import OpenActivityPanel from './OpenActivityPanel'

vi.mock('../../api/activities', () => ({ joinActivity: vi.fn() }))
vi.mock('../WeatherChip/WeatherChip', () => ({ default: () => null }))

import { joinActivity } from '../../api/activities'

const base = {
  id: 7, title: 'Біг', category: 'gathering', latitude: 50, longitude: 30, live_status: 'active',
  max_participants: 5, participants_count: 2, spots_left: 3, requires_approval: false,
  distance_m: 400, my_status: null, creator: { id: 1, username: 'olya' },
}

beforeEach(() => vi.clearAllMocks())

describe('OpenActivityPanel', () => {
  it('joins and reports the activity back', async () => {
    joinActivity.mockResolvedValue({ status: 200, data: { id: 7 } })
    const onJoined = vi.fn()
    render(<OpenActivityPanel activity={base} canJoin onJoined={onJoined} onRequested={vi.fn()} />)
    expect(screen.getByText('2 з 5')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Приєднатися'))
    await waitFor(() => expect(onJoined).toHaveBeenCalledWith({ id: 7 }))
  })

  it('sends a join request when approval is required', async () => {
    joinActivity.mockResolvedValue({ status: 202, data: {} })
    const onRequested = vi.fn()
    render(<OpenActivityPanel activity={{ ...base, requires_approval: true }} canJoin onJoined={vi.fn()} onRequested={onRequested} />)
    fireEvent.click(screen.getByText('Надіслати заявку'))
    await waitFor(() => expect(onRequested).toHaveBeenCalled())
  })

  it('does not offer joining when full', () => {
    render(<OpenActivityPanel activity={{ ...base, spots_left: 0 }} canJoin onJoined={vi.fn()} onRequested={vi.fn()} />)
    expect(screen.getByText('Усі місця зайняті.')).toBeInTheDocument()
    expect(screen.queryByText('Приєднатися')).not.toBeInTheDocument()
  })
})
