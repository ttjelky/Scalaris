// Спільний фейковий WebSocket для тестів сокет-хуків
export class MockWebSocket {
  static instances = []
  static CONNECTING = 0
  static OPEN = 1
  static CLOSING = 2
  static CLOSED = 3

  constructor(url) {
    this.url = url
    this.readyState = MockWebSocket.CONNECTING
    this.sent = []
    this.onopen = null
    this.onmessage = null
    this.onclose = null
    MockWebSocket.instances.push(this)
  }

  send(data) { this.sent.push(JSON.parse(data)) }

  close(code = 1000) {
    this.readyState = MockWebSocket.CLOSED
    this.onclose?.({ code })
  }

  // хелпери для тестів
  open() {
    this.readyState = MockWebSocket.OPEN
    this.onopen?.()
  }

  receive(payload) {
    this.onmessage?.({ data: typeof payload === 'string' ? payload : JSON.stringify(payload) })
  }

  static last() {
    return MockWebSocket.instances[MockWebSocket.instances.length - 1]
  }
}
