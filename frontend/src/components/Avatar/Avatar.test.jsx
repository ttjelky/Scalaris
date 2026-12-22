import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import Avatar from './Avatar'

describe('Avatar', () => {
  it('shows the first letter without a photo', () => {
    render(<Avatar person={{ username: 'олена' }} />)
    expect(screen.getByText('О')).toBeInTheDocument()
  })

  it('falls back to the letter when the photo fails, and tries a new photo', () => {
    const { container, rerender } = render(<Avatar person={{ username: 'bob', avatar: '/a.jpg' }} />)
    fireEvent.error(container.querySelector('img'))
    expect(screen.getByText('B')).toBeInTheDocument()

    rerender(<Avatar person={{ username: 'bob', avatar: '/b.jpg' }} />)
    expect(container.querySelector('img')).toHaveAttribute('src', '/b.jpg')
  })
})
