import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import LiveScreen from './LiveScreen'

const cross = {
  id: 1, category: 'cross', title: 'Ранковий крос', live_status: 'active', duration_seconds: 600,
  checkpoints: [
    { id: 11, order: 1, latitude: 50.45, longitude: 30.52 },
    { id: 12, order: 2, latitude: 50.459, longitude: 30.52 },
  ],
  participants: [],
}
const show = (props) => {
  const handlers = { onMap: vi.fn(), onMore: vi.fn() }
  render(<LiveScreen activity={cross} elapsed={60000} position={[50.45, 30.52]} {...handlers} {...props} />)
  return handlers
}

describe('LiveScreen', () => {
  it('shows the distance to the next checkpoint and the time left', () => {
    const { onMap } = show({ me: { id: 1, passed_checkpoints: [11] } })
    expect(screen.getByText('до чекпоінту 2 з 2')).toBeInTheDocument()
    expect(screen.getByText('1.0 км')).toBeInTheDocument()
    expect(screen.getByText('09:00')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Карта' }))
    expect(onMap).toHaveBeenCalled()
  })

  it('celebrates when every checkpoint is passed', () => {
    show({ me: { id: 1, passed_checkpoints: [11, 12] } })
    expect(screen.getByText('Фініш!')).toBeInTheDocument()
  })

  it('shows my quest distance, the gap and my row even outside the top three', () => {
    const participants = [4, 3, 2, 1].map((km, i) => ({ id: i + 1, username: `u${i + 1}`, distance_km: km }))
    show({ activity: { ...cross, category: 'quest', participants }, me: participants[3] })
    expect(screen.getByText('1.00')).toBeInTheDocument()
    expect(screen.getByText('До u3 — 1.0 км')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((li) => li.textContent[0])).toEqual(['1', '2', '4'])
  })
})
