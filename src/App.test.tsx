import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import {
  filterByName,
  resolveApiUrl,
  selectTopShows,
  type Show,
} from './api/tvmaze'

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
    expect(screen.getByRole('status', { busy: true })).toHaveTextContent('Loading shows…')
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

describe('filterByName', () => {
  const shows = [makeShow(1, { name: 'Game of Thrones' }), makeShow(2, { name: 'The Witcher' })]

  it('matches a substring of the name, ignoring case and outer spaces', () => {
    expect(filterByName(shows, '  THRONES ').map((s) => s.id)).toEqual([1])
    expect(filterByName(shows, 'thr').map((s) => s.id)).toEqual([1])
  })

  it('ignores diacritics on both sides', () => {
    const pokemon = [makeShow(3, { name: 'Pokémon' })]
    expect(filterByName(pokemon, 'pokemon')).toHaveLength(1)
    expect(filterByName([makeShow(4, { name: 'Pokemon' })], 'POKÉMON')).toHaveLength(1)
  })

  it('keeps all shows for an empty query', () => {
    expect(filterByName(shows, '')).toHaveLength(2)
  })
})

describe('Search', () => {
  // Топ-20 для /shows, решта відповідей — за шляхом /search/shows?q=
  function routeFetch(search: (query: string) => Response | Promise<Response>) {
    return vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input))
      if (url.pathname === '/search/shows') {
        return search(url.searchParams.get('q') ?? '')
      }
      return jsonResponse([makeShow(1, { name: 'Top Show' })])
    })
  }

  function typeQuery(value: string) {
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search shows by name' }), {
      target: { value },
    })
  }

  it('shows only cards whose name contains the query', async () => {
    const fetchMock = routeFetch(() =>
      jsonResponse([
        { score: 0.9, show: makeShow(10, { name: 'Game of Thrones', weight: 99 }) },
        { score: 0.8, show: makeShow(11, { name: 'Board Games', weight: 98 }) },
        // Нечіткий збіг API без «game» у назві
        { score: 0.5, show: makeShow(12, { name: 'The Witcher' }) },
        { score: 0.4, show: makeShow(13, { name: 'Game Night', image: null }) },
      ]),
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    await screen.findByText('Top Show')

    typeQuery(' game ')

    expect(await screen.findByText('Game of Thrones')).toBeInTheDocument()
    const names = within(screen.getByRole('list'))
      .getAllByRole('heading')
      .map((h) => h.textContent)
    expect(names).toEqual(['Game of Thrones', 'Board Games'])
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/search/shows?q=game'),
      expect.anything(),
    )
  })

  it('shows a message when nothing matches', async () => {
    vi.stubGlobal(
      'fetch',
      routeFetch(() => jsonResponse([{ score: 0.5, show: makeShow(12, { name: 'Pokémon' }) }])),
    )
    render(<App />)
    await screen.findByText('Top Show')

    typeQuery('qwzx')

    expect(await screen.findByText('No shows match “qwzx”.')).toHaveAttribute(
      'role',
      'status',
    )
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('shows the top shows again after the query is cleared', async () => {
    vi.stubGlobal('fetch', routeFetch(() => jsonResponse([])))
    render(<App />)
    await screen.findByText('Top Show')

    typeQuery('qwzx')
    await screen.findByText('No shows match “qwzx”.')
    typeQuery('')

    expect(await screen.findByText('Top Show')).toBeInTheDocument()
  })

  it('shows the top shows right after clearing, without the 300 ms delay', async () => {
    const fetchMock = routeFetch(() =>
      jsonResponse([{ score: 0.9, show: makeShow(10, { name: 'Game of Thrones' }) }]),
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    await screen.findByText('Top Show')
    typeQuery('game')
    await screen.findByText('Game of Thrones')
    fetchMock.mockClear()

    // Лише пробіли — теж порожній запит
    typeQuery('   ')

    // Одразу, без таймера і без нового запиту: топ-20 береться з кешу
    expect(screen.queryByText('Game of Thrones')).not.toBeInTheDocument()
    expect(screen.getByText('Top Show')).toBeInTheDocument()
    expect(screen.queryByRole('status', { busy: true })).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not repeat the old search when a character follows the clear at once', async () => {
    const search = vi.fn((query: string) =>
      jsonResponse([{ score: 0.9, show: makeShow(20, { name: `${query} show` }) }]),
    )
    vi.stubGlobal('fetch', routeFetch(search))
    render(<App />)
    await screen.findByText('Top Show')
    typeQuery('game')
    await screen.findByText('game show')

    // Очищення і новий символ без паузи між ними
    typeQuery('')
    typeQuery('b')

    expect(screen.queryByText('game show')).not.toBeInTheDocument()
    expect(await screen.findByText('b show')).toBeInTheDocument()
    expect(search.mock.calls).toEqual([['game'], ['b']])
  })

  it('shows a loader, not an old error, when the same query is searched again', async () => {
    const search = vi
      .fn<(query: string) => Response | Promise<Response>>()
      .mockReturnValueOnce(jsonResponse({}, 500))
      // Далі відповіді не приходять: перевіряємо стан під час запиту
      .mockImplementation(() => new Promise<Response>(() => {}))
    vi.stubGlobal('fetch', routeFetch(search))
    render(<App />)
    await screen.findByText('Top Show')

    typeQuery('game')
    await screen.findByRole('alert')
    typeQuery('gam')
    await waitFor(() => expect(search).toHaveBeenLastCalledWith('gam'))
    typeQuery('game')
    await waitFor(() => expect(search).toHaveBeenCalledTimes(3))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { busy: true })).toBeInTheDocument()
  })

  it('announces results in one persistent status region', async () => {
    vi.stubGlobal(
      'fetch',
      routeFetch(() =>
        jsonResponse([
          { score: 0.9, show: makeShow(10, { name: 'Game of Thrones' }) },
          { score: 0.8, show: makeShow(11, { name: 'Board Games' }) },
        ]),
      ),
    )
    render(<App />)
    await screen.findByText('Top Show')
    const region = screen.getByText('Showing top 1 shows.')
    expect(region).toHaveAttribute('role', 'status')

    typeQuery('game')
    expect(await screen.findByText('2 shows found.')).toBe(region)

    typeQuery('qwzx')
    expect(await screen.findByText('No shows match “qwzx”.')).toBe(region)
  })

  it('shows the 10-results hint only while there is a query', async () => {
    vi.stubGlobal('fetch', routeFetch(() => jsonResponse([])))
    render(<App />)
    await screen.findByText('Top Show')
    const input = screen.getByRole('searchbox', { name: 'Search shows by name' })
    expect(screen.queryByText(/up to 10 matches/)).not.toBeInTheDocument()

    typeQuery('game')
    expect(input).toHaveAccessibleDescription('Searches TVmaze and shows up to 10 matches.')

    typeQuery('  ')
    expect(screen.queryByText(/up to 10 matches/)).not.toBeInTheDocument()
  })

  it('shows a readable error when a search result has a show without rating', async () => {
    const { rating: _rating, ...noRating } = makeShow(10, { name: 'Game' })
    vi.stubGlobal('fetch', routeFetch(() => jsonResponse([{ score: 0.9, show: noRating }])))
    render(<App />)
    await screen.findByText('Top Show')

    typeQuery('game')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Unexpected response from server.')
    expect(alert).not.toHaveTextContent('Cannot read')
  })

  it('sends one search for the last value while typing', async () => {
    const search = vi.fn((query: string) =>
      jsonResponse([{ score: 0.9, show: makeShow(20, { name: `${query} show` }) }]),
    )
    vi.stubGlobal('fetch', routeFetch(search))
    render(<App />)
    await screen.findByText('Top Show')

    for (const value of ['g', 'ga', 'gam', 'game']) typeQuery(value)
    expect(await screen.findByText('game show')).toBeInTheDocument()
    expect(search.mock.calls).toEqual([['game']])

    // Після очищення новий текст не повторює попередній пошук
    typeQuery('')
    await screen.findByText('Top Show')
    typeQuery('b')
    typeQuery('br')
    expect(await screen.findByText('br show')).toBeInTheDocument()
    expect(search.mock.calls).toEqual([['game'], ['br']])
  })

  it('shows a readable error when a search result has no show', async () => {
    vi.stubGlobal('fetch', routeFetch(() => jsonResponse([{ score: 0.9 }])))
    render(<App />)
    await screen.findByText('Top Show')

    typeQuery('game')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Unexpected response from server.')
    expect(alert).not.toHaveTextContent('Cannot read')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('shows an error with retry for a failed search, and repeats it', async () => {
    const search = vi
      .fn<(query: string) => Response>()
      .mockReturnValueOnce(jsonResponse({}, 500))
      .mockReturnValueOnce(
        jsonResponse([{ score: 0.9, show: makeShow(10, { name: 'Breaking Bad' }) }]),
      )
    vi.stubGlobal('fetch', routeFetch(search))
    render(<App />)
    await screen.findByText('Top Show')

    typeQuery('breaking')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Search failed.')
    expect(alert).toHaveTextContent('HTTP 500')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Breaking Bad')).toBeInTheDocument()
    expect(search).toHaveBeenCalledTimes(2)
    expect(search).toHaveBeenLastCalledWith('breaking')
  })
})

describe('Theme', () => {
  function renderApp() {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<App />)
  }

  const option = (name: string) => screen.getByRole('radio', { name })

  afterEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
  })

  it('selects System when nothing is saved', () => {
    renderApp()
    expect(screen.getByRole('group', { name: 'Theme' })).toBeInTheDocument()
    expect(option('System')).toBeChecked()
    expect(document.documentElement).not.toHaveAttribute('data-theme')
  })

  it('applies and saves Dark when it is clicked', () => {
    renderApp()
    fireEvent.click(option('Dark'))
    expect(option('Dark')).toBeChecked()
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem('theme')).toBe('dark')
  })

  it('restores the saved choice', () => {
    localStorage.setItem('theme', 'light')
    renderApp()
    expect(option('Light')).toBeChecked()
  })

  it('removes the saved choice and the attribute when System is clicked', () => {
    localStorage.setItem('theme', 'dark')
    document.documentElement.dataset.theme = 'dark'
    renderApp()
    fireEvent.click(option('System'))
    expect(option('System')).toBeChecked()
    expect(localStorage.getItem('theme')).toBeNull()
    expect(document.documentElement).not.toHaveAttribute('data-theme')
  })

  it('falls back to System for an unknown saved value', () => {
    localStorage.setItem('theme', 'blue')
    renderApp()
    expect(option('System')).toBeChecked()
  })
})

describe('Footer', () => {
  it('links to TVmaze and the CC BY-SA 4.0 license', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<App />)
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: 'TVmaze' })).toHaveAttribute(
      'href',
      'https://www.tvmaze.com',
    )
    expect(within(footer).getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by-sa/4.0/',
    )
  })
})
