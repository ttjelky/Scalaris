import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useEffect } from 'react'
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import api from '../../api/axios'
import useCreateFlow from '../../pages/Home/hooks/useCreateFlow'
import CreateFlow from './CreateFlow'

vi.mock('../../api/axios', () => ({ default: { post: vi.fn(), get: vi.fn() } }))
vi.mock('../WeatherChip/WeatherChip', () => ({ default: () => null }))

const ME = [50.45, 30.52]
const BOB = { id: 7, username: 'bob' }
// доступ до чернетки з тестів: точки ставить карта, якої тут немає
const probe = {}

function Harness({ type, open, kind, place, position = ME, onCreated }) {
  const flow = useCreateFlow(position)
  useEffect(() => { probe.flow = flow })
  if (!flow.draft) return <button onClick={() => flow.start(type, { open, kind, place })}>start</button>
  return (
    <CreateFlow draft={flow.draft} flow={flow} position={position} nearbyUsers={[BOB]} onLocate={() => {}} onCreated={onCreated} />
  )
}

function begin(props) {
  const onCreated = vi.fn()
  render(<Harness {...props} onCreated={onCreated} />)
  fireEvent.click(screen.getByText('start'))
  return onCreated
}
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Далі' }))
const body = () => api.post.mock.calls[0][1]

describe('CreateFlow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.post.mockResolvedValue({ data: { id: 1 } })
    api.get.mockResolvedValue({ data: [] })
  })

  it('creates a gathering at my position in three taps after picking a person', async () => {
    const onCreated = begin({ type: 'gathering' })
    next()
    next()
    fireEvent.click(screen.getByRole('button', { name: /bob/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Зібратися' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith({ id: 1 }))
    expect(body()).toMatchObject({
      category: 'gathering', latitude: 50.45, longitude: 30.52, participant_ids: [7], geofence_radius_m: 50, is_open: false,
    })
  })

  it('does not leave the first step of a cross with fewer than two checkpoints', () => {
    begin({ type: 'cross', open: true })
    next()
    expect(screen.getByText('Потрібно мінімум 2 чекпоінти — торкнись карти.')).toBeInTheDocument()
    expect(probe.flow.draft.step).toBe(0)
  })

  it('sends the checkpoints of a cross in the tapped order', async () => {
    begin({ type: 'cross', open: true })
    act(() => { probe.flow.addPoint([50.1, 30.1]); probe.flow.addPoint([50.2, 30.2]) })
    next()
    fireEvent.click(screen.getByRole('radio', { name: 'Без обмеження часу' }))
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Створити крос' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(body().checkpoints_data).toEqual([
      { latitude: 50.1, longitude: 30.1, radius_m: 30, order: 1, name: '' },
      { latitude: 50.2, longitude: 30.2, radius_m: 30, order: 2, name: '' },
    ])
    expect(body()).not.toHaveProperty('duration_seconds')
    expect(body().latitude).toBe(50.1)
  })

  it('starts at the chosen real place and keeps its name', async () => {
    begin({ type: 'gathering', open: true, kind: 'coffee', place: { name: 'Кав’ярня Пінка', point: [50.4, 30.4] } })
    next()
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Зібратися' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(body()).toMatchObject({
      category: 'gathering', kind: 'coffee', title: 'Кава', place_name: 'Кав’ярня Пінка', latitude: 50.4, longitude: 30.4,
    })
  })

  it('forgets the place name once the pin is dragged away', () => {
    begin({ type: 'gathering', place: { name: 'Парк', point: [50.4, 30.4] } })
    expect(screen.getByText('Парк')).toBeInTheDocument()
    act(() => probe.flow.movePoint(0, [50.41, 30.41]))
    expect(screen.queryByText('Парк')).not.toBeInTheDocument()
  })

  it('sends hunt places with names and a wider radius, without duplicates', async () => {
    begin({ type: 'hunt', open: true })
    next()
    expect(screen.getByText('Обери щонайменше два місця.')).toBeInTheDocument()
    act(() => {
      probe.flow.addPoint([50.1, 30.1], 'Музей')
      probe.flow.addPoint([50.2, 30.2])
      probe.flow.addPoint([50.1, 30.1], 'Музей')
    })
    next()
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Почати полювання' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(body()).toMatchObject({ category: 'hunt', duration_seconds: 3600 })
    expect(body()).not.toHaveProperty('kind')
    expect(body().checkpoints_data).toEqual([
      { latitude: 50.1, longitude: 30.1, radius_m: 60, order: 1, name: 'Музей' },
      { latitude: 50.2, longitude: 30.2, radius_m: 30, order: 2, name: '' },
    ])
  })

  it('asks for a participant unless the activity is open to everyone', async () => {
    begin({ type: 'quest' })
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Почати квест' }))
    expect(await screen.findByText('Обери хоча б одного учасника або зроби активність відкритою.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Відкрита для всіх' }))
    fireEvent.click(screen.getByRole('button', { name: 'Почати квест' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(body()).toMatchObject({ category: 'quest', duration_seconds: 900, is_open: true })
  })

  it('returns to the step that owns a server error', async () => {
    api.post.mockRejectedValue({ response: { status: 400, data: { scheduled_at: ['Час уже минув.'] } } })
    begin({ type: 'gathering', open: true })
    next()
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Зібратися' }))
    expect(await screen.findByText('Час уже минув.')).toBeInTheDocument()
    await waitFor(() => expect(probe.flow.draft.step).toBe(1))
  })

  it('requires a name for a zone', async () => {
    begin({ type: 'zone' })
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Створити зону' }))
    expect(await screen.findByText('Введіть назву зони.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Назва зони'), { target: { value: 'Поле' } })
    fireEvent.click(screen.getByRole('button', { name: 'Створити зону' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(body()).toMatchObject({ category: 'zone', title: 'Поле', geofence_radius_m: 80, is_friends_only: false })
  })
})
