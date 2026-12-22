import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import PlacePanel from './PlacePanel'

const place = { id: 'x', name: 'Пінка', type: 'Кав’ярня', group: 'cafe', point: [50.45, 30.52] }
const props = { place, activities: [], zones: [], onOpen: vi.fn(), onZone: vi.fn(), onStart: vi.fn() }

describe('PlacePanel', () => {
  it('offers what people do in such a place first', () => {
    render(<PlacePanel {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Випити кави тут' }))
    expect(props.onStart).toHaveBeenCalledWith('gathering', 'coffee')
    fireEvent.click(screen.getByRole('button', { name: /Тут постійно грають/ }))
    expect(props.onStart).toHaveBeenCalledWith('zone', '')
  })

  it('shows only activities at this very place', () => {
    const at = (id, title, latitude) => ({ id, title, category: 'gathering', kind: 'coffee', live_status: 'active', latitude, longitude: 30.52 })
    render(<PlacePanel {...props} activities={[at(1, 'Кава з Олею', 50.4501), at(2, 'Деінде', 50.46)]} />)
    fireEvent.click(screen.getByRole('button', { name: /Кава з Олею/ }))
    expect(props.onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }))
    expect(screen.queryByText('Деінде')).not.toBeInTheDocument()
  })

  it('does not start anything while another activity is on', () => {
    render(<PlacePanel {...props} onStart={null} />)
    expect(screen.getByText('Спочатку заверши поточну активність')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
