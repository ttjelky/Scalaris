import '@testing-library/jest-dom'

// тести перевіряють українські тексти — фіксуємо мову незалежно від jsdom (en-US)
localStorage.setItem('scalaris:lang', 'uk')
// онбординг першого запуску в тестах не потрібен
localStorage.setItem('scalaris:onboarded', '1')

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
})

Object.defineProperty(navigator, 'geolocation', {
  writable: true,
  value: {
    getCurrentPosition: (success) => success({ coords: { latitude: 50.45, longitude: 30.52 } }),
    watchPosition: () => 1,
    clearWatch: () => {},
  },
})

class MockIntersectionObserver {
  constructor() {}
  observe() { return null }
  unobserve() { return null }
  disconnect() { return null }
}
Object.defineProperty(window, 'IntersectionObserver', {
  writable: true,
  value: MockIntersectionObserver,
})

// Stub ResizeObserver
class MockResizeObserver {
  constructor() {}
  observe() { return null }
  unobserve() { return null }
  disconnect() { return null }
}
Object.defineProperty(window, 'ResizeObserver', {
  writable: true,
  value: MockResizeObserver,
})

const originalError = console.error
globalThis.beforeAll(() => {
  console.error = (...args) => {
    if (typeof args[0] === 'string' && args[0].includes('Warning:')) return
    originalError(...args)
  }
})
globalThis.afterAll(() => {
  console.error = originalError
})
