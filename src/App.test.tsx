import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { resolveApiUrl, selectTopShows, type Show } from './api/tvmaze'

function makeShow(id: number, overrides: Partial<Show> = {}): Show {
  return {
    id,
    url: `https://www.tvmaze.com/shows/${id}`,
    name: `Show ${id}`,
    premiered: '2014-01-01',
    weight: 90,
    rating: { average: 7.5 },
    image: {
      medium: `https://static.tvmaze.com/medium/${id}.jpg`,
      original: `https://static.tvmaze.com/original/${id}.jpg`,
    },
    ...overrides,
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('resolveApiUrl', () => {
  it('falls back to the default URL when the value is missing or blank', () => {
    expect(resolveApiUrl(undefined)).toBe('https://api.tvmaze.com')
    expect(resolveApiUrl('')).toBe('https://api.tvmaze.com')
    expect(resolveApiUrl('   ')).toBe('https://api.tvmaze.com')
  })

  it('removes trailing slashes', () => {
    expect(resolveApiUrl('https://example.test/')).toBe('https://example.test')
    expect(resolveApiUrl('https://example.test//')).toBe('https://example.test')
    expect(resolveApiUrl('https://example.test')).toBe('https://example.test')
  })
})

describe('selectTopShows', () => {
  it('excludes shows without an image, even with the highest weight', () => {
    const shows = [
      makeShow(1, { weight: 100, image: null }),
      makeShow(2, { weight: 50 }),
    ]
    expect(selectTopShows(shows).map((s) => s.id)).toEqual([2])
  })

  it('sorts by weight desc, then rating desc (null last), then id asc', () => {
    const shows = [
      makeShow(1, { weight: 90, rating: { average: 9 } }),
      makeShow(2, { weight: 100, rating: { average: null } }),
      makeShow(3, { weight: 100, rating: { average: 8 } }),
      makeShow(4, { weight: 100, rating: { average: 8 } }),
      makeShow(5, { weight: 100, rating: { average: 6 } }),
    ]
    expect(selectTopShows(shows).map((s) => s.id)).toEqual([3, 4, 5, 2, 1])
  })

  it('returns at most 20 shows', () => {
    const shows = Array.from({ length: 30 }, (_, i) => makeShow(i + 1))
    expect(selectTopShows(shows)).toHaveLength(20)
  })
})

describe('App', () => {
  it('shows a loading indicator while the request is pending', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<App />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading shows…')
  })

  it('renders 20 cards with image, name, year and rating', async () => {
    const shows = [
      ...Array.from({ length: 22 }, (_, i) => makeShow(i + 1)),
      makeShow(99, { weight: 100, image: null }),
    ]
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(shows)))
    render(<App />)

    const list = await screen.findByRole('list')
    const cards = within(list).getAllByRole('link')
    expect(cards).toHaveLength(20)
    for (const card of cards) {
      expect(within(card).getByRole('img')).toHaveAttribute('src')
      expect(within(card).getByRole('heading')).not.toBeEmptyDOMElement()
      expect(card).toHaveTextContent('2014')
      expect(card).toHaveTextContent('7.5')
    }
    expect(screen.queryByText('Show 99')).not.toBeInTheDocument()
  })

  it('announces the rating to screen readers, including a missing one', async () => {
    const shows = [
      makeShow(1, { rating: { average: 8.7 } }),
      makeShow(2, { rating: { average: null } }),
    ]
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(shows)))
    render(<App />)

    // Текст, який чує скрінрідер: без вузлів з aria-hidden
    const spokenText = (el: HTMLElement) => {
      const clone = el.cloneNode(true) as HTMLElement
      clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove())
      return clone.textContent?.replace(/\s+/g, ' ').trim()
    }

    const list = await screen.findByRole('list')
    const [rated, unrated] = within(list).getAllByRole('link')
    expect(spokenText(rated)).toContain('Rating 8.7')
    expect(spokenText(unrated)).toContain('Rating not available')
    // Видимий «—» прихований від скрінрідера
    expect(within(unrated).getByText('—')).toHaveAttribute('aria-hidden', 'true')
  })

  it('shows an error with retry when there are no shows with an image', async () => {
    const shows = [makeShow(1, { image: null }), makeShow(2, { image: null })]
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(shows)))
    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No shows to display.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('shows a readable error when the response is not JSON', async () => {
    const html = new Response('<!doctype html><p>Login</p>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    })
    vi.stubGlobal('fetch', vi.fn(async () => html))
    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Unexpected response from server.')
    expect(alert).not.toHaveTextContent('JSON')
  })

  it('shows a readable error when the JSON is not a list', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ shows: [] })))
    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Unexpected response from server.')
    expect(alert).not.toHaveTextContent('is not a function')
  })

  it('shows a readable network error when fetch fails without a response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Network error. Check your connection.')
    expect(alert).not.toHaveTextContent('Failed to fetch')
  })

  it('does not report a data-processing error as a network error', async () => {
    // Шоу без поля rating: selectTopShows кине TypeError уже після fetch
    const broken = [1, 2].map((id) => ({ ...makeShow(id), rating: undefined }))
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(broken)))
    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert).not.toHaveTextContent('Network error')
  })

  it('shows an error with retry, and loads cards after retry', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 500))
      .mockResolvedValueOnce(jsonResponse([makeShow(1)]))
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not load shows.')
    expect(alert).toHaveTextContent('HTTP 500')

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Show 1')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
