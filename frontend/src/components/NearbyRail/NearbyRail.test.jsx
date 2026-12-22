import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { joinActivity } from '../../api/activities'
import NearbyRail from './NearbyRail'

vi.mock('../../api/activities', () => ({ joinActivity: vi.fn() }))

const coffee = {
  id: 3, category: 'gathering', title: 'Кава біля фонтану', distance_m: 400, spots_left: 5,
  live_status: 'active', my_status: null, requires_approval: false,
}
const zone = { id: 9, title: 'Баскетбол', latitude: 50.46, longitude: 30.52, present_count: 2, schedule: '' }

function renderRail(props) {
  const handlers = { onOpen: vi.fn(), onZone: vi.fn(), onJoined: vi.fn(), onRequested: vi.fn(), onError: vi.fn() }
  render(<NearbyRail activities={[coffee]} zones={[]} position={[50.45, 30.52]} {...handlers} {...props} />)
  return handlers
}

describe('NearbyRail', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows distance and free spots, and joins in one tap', async () => {
    joinActivity.mockResolvedValue({ status: 200, data: { id: 3 } })
    const { onJoined, onOpen } = renderRail()
    expect(screen.getByText('400 м · 5 місць')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Іду: Кава біля фонтану' }))
    await waitFor(() => expect(onJoined).toHaveBeenCalledWith({ id: 3 }))
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('sends a request when the author approves everyone', async () => {
    joinActivity.mockResolvedValue({ status: 202, data: {} })
    const { onRequested } = renderRail({ activities: [{ ...coffee, requires_approval: true }] })
    fireEvent.click(screen.getByRole('button', { name: 'Прошусь: Кава біля фонтану' }))
    await waitFor(() => expect(onRequested).toHaveBeenCalled())
  })

  it('offers no button when full or already going', () => {
    renderRail({ activities: [{ ...coffee, spots_left: 0 }, { ...coffee, id: 4, my_status: 'accepted' }] })
    expect(screen.getByText('Місць немає')).toBeInTheDocument()
    expect(screen.getByText('Ти йдеш')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Іду/ })).not.toBeInTheDocument()
  })

  it('puts the closest first and opens a zone', () => {
    const { onZone } = renderRail({ zones: [zone] })
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Кава біля фонтану')
    fireEvent.click(screen.getByRole('button', { name: /Баскетбол/ }))
    expect(onZone).toHaveBeenCalledWith(zone)
  })

  it('says it is quiet when nothing is on', () => {
    renderRail({ activities: [] })
    expect(screen.getByText(/Поки тихо/)).toBeInTheDocument()
  })
})
