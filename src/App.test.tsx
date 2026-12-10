import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import {
  filterByName,
  resolveApiUrl,
  selectTopShows,
  showDetails,
  summaryParagraphs,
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
    summary: null,
    genres: [],
    status: 'Ended',
    runtime: 60,
    averageRuntime: 60,
    network: null,
    webChannel: null,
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
    const cards = within(list).getAllByRole('listitem')
    expect(cards).toHaveLength(20)
    for (const card of cards) {
      // Постер декоративний (alt=""): назву дає кнопка
      expect(card.querySelector('img')).toHaveAttribute('src')
      expect(card.querySelector('img')).toHaveAttribute('alt', '')
      const heading = within(card).getByRole('heading')
      expect(heading).not.toBeEmptyDOMElement()
      // Кнопка в заголовку відкриває вікно, а не веде на TVmaze
      expect(within(heading).getByRole('button')).toHaveAccessibleName(heading.textContent)
      expect(within(card).queryByRole('link')).not.toBeInTheDocument()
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
    const [rated, unrated] = within(list).getAllByRole('listitem')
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

describe('summaryParagraphs', () => {
  it('removes tags and keeps each paragraph separately', () => {
    expect(
      summaryParagraphs('<p><b>Fargo</b> is a <i>crime</i> drama.</p><p>Season&nbsp;2 &amp; 3.</p>'),
    ).toEqual(['Fargo is a crime drama.', 'Season 2 & 3.'])
  })

  it('keeps text without paragraphs and puts a space at <br>', () => {
    expect(summaryParagraphs('One line<br>next line')).toEqual(['One line next line'])
    expect(summaryParagraphs('<p>Created by X<br/>Starring Y</p>')).toEqual([
      'Created by X Starring Y',
    ])
    expect(summaryParagraphs('Plain text')).toEqual(['Plain text'])
  })

  it('splits table cells and definition lists into paragraphs', () => {
    expect(
      summaryParagraphs('<table><tr><td>Drama</td><td>Crime</td></tr></table>'),
    ).toEqual(['Drama', 'Crime'])
    expect(summaryParagraphs('<dl><dt>Creator</dt><dd>X</dd></dl>')).toEqual(['Creator', 'X'])
    expect(summaryParagraphs('<section>One</section><article>Two</article><pre>Three</pre>')).toEqual(
      ['One', 'Two', 'Three'],
    )
  })

  it('drops the text of <script> and <style>', () => {
    expect(
      summaryParagraphs('<p>Text</p><script>alert(1)</script><style>p{}</style><p>More</p>'),
    ).toEqual(['Text', 'More'])
  })

  it('keeps text outside <p> as its own paragraphs, in order', () => {
    expect(
      summaryParagraphs('Intro <b>sentence</b>.<p>Main paragraph.</p>Outro.<ul><li>One</li><li>Two</li></ul>'),
    ).toEqual(['Intro sentence.', 'Main paragraph.', 'Outro.', 'One', 'Two'])
  })

  it('returns nothing for an empty or missing summary', () => {
    expect(summaryParagraphs(null)).toEqual([])
    expect(summaryParagraphs(undefined)).toEqual([])
    expect(summaryParagraphs('')).toEqual([])
    expect(summaryParagraphs('<p></p>')).toEqual([])
    expect(summaryParagraphs('<p>  </p><p></p>')).toEqual([])
  })
})

describe('showDetails', () => {
  it('lists only rows that have a value', () => {
    const show = makeShow(1, {
      genres: ['Drama', ' ', 'Crime'],
      status: 'Running',
      runtime: 60,
      network: { name: 'AMC' },
    })
    expect(showDetails(show)).toEqual([
      { label: 'Genres', value: 'Drama, Crime' },
      { label: 'Status', value: 'Running' },
      { label: 'Runtime', value: '60 min' },
      { label: 'Network', value: 'AMC' },
    ])
  })

  it('uses averageRuntime when runtime is missing', () => {
    const show = makeShow(1, { runtime: null, averageRuntime: 48 })
    expect(showDetails(show)).toContainEqual({ label: 'Runtime', value: '48 min' })
  })

  it('shows network and web channel as two rows', () => {
    const show = makeShow(1, { network: { name: 'Disney XD' }, webChannel: { name: 'Disney+' } })
    const rows = showDetails(show)
    expect(rows).toContainEqual({ label: 'Network', value: 'Disney XD' })
    expect(rows).toContainEqual({ label: 'Web channel', value: 'Disney+' })
  })

  it('returns no rows when every field is empty, null or missing', () => {
    const empty = makeShow(1, {
      genres: [],
      status: '  ',
      runtime: null,
      averageRuntime: 0,
      network: { name: '' },
      webChannel: null,
    })
    expect(showDetails(empty)).toEqual([])
    // Поля, яких у відповіді немає зовсім
    const { genres: _g, status: _s, runtime: _r, averageRuntime: _a, network: _n, webChannel: _w, ...bare } =
      makeShow(2)
    expect(showDetails(bare as Show)).toEqual([])
  })
})

describe('Details', () => {
  const full = makeShow(1, {
    name: 'Breaking Bad',
    premiered: '2008-01-20',
    rating: { average: 9.2 },
    summary: '<p><b>Breaking Bad</b> follows Walter White &amp; Jesse.</p><p>Second part.</p>',
    genres: ['Drama', 'Crime', 'Thriller'],
    status: 'Ended',
    runtime: 60,
    network: { name: 'AMC' },
  })

  const sparse = makeShow(2, {
    name: 'Utopia',
    premiered: null,
    rating: { average: null },
    summary: null,
    genres: [],
    status: '',
    runtime: null,
    averageRuntime: null,
    network: null,
    webChannel: null,
  })

  async function openDetails(shows: Show[], name: string) {
    const fetchMock = vi.fn(async () => jsonResponse(shows))
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name }))
    return { dialog: screen.getByRole('dialog', { name }), fetchMock }
  }

  it('opens a dialog with the show details from the card data', async () => {
    const { dialog, fetchMock } = await openDetails([full], 'Breaking Bad')

    expect(dialog).toHaveAttribute('open')
    expect(dialog.querySelector('img.details__poster')).toHaveAttribute(
      'src',
      full.image?.medium,
    )
    expect(within(dialog).getByRole('heading', { name: 'Breaking Bad' })).toBeInTheDocument()
    expect(dialog).toHaveTextContent('2008')
    expect(dialog).toHaveTextContent('9.2')
    expect(within(dialog).getByText('Breaking Bad follows Walter White & Jesse.')).toBeInTheDocument()
    expect(within(dialog).getByText('Second part.')).toBeInTheDocument()
    expect(dialog.innerHTML).not.toContain('&lt;')

    const terms = within(dialog).getAllByRole('term').map((el) => el.textContent)
    const values = within(dialog).getAllByRole('definition').map((el) => el.textContent)
    expect(terms).toEqual(['Genres', 'Status', 'Runtime', 'Network'])
    expect(values).toEqual(['Drama, Crime, Thriller', 'Ended', '60 min', 'AMC'])

    const link = within(dialog).getByRole('link', { name: /View on TVmaze/ })
    expect(link).toHaveAttribute('href', full.url)
    expect(link).toHaveAttribute('target', '_blank')
    // Дані з тієї самої відповіді: нового запиту немає
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('gives the card and dialog posters alt, width, height and lazy loading', async () => {
    const { dialog } = await openDetails([full], 'Breaking Bad')

    const posters = [
      screen.getAllByRole('listitem')[0].querySelector('img'),
      dialog.querySelector('img.details__poster'),
    ]
    for (const poster of posters) {
      // alt="" — постер декоративний, назву дає кнопка або заголовок
      expect(poster).toHaveAttribute('alt', '')
      expect(poster).toHaveAttribute('width', '210')
      expect(poster).toHaveAttribute('height', '295')
      expect(poster).toHaveAttribute('loading', 'lazy')
    }
  })

  it('does not show empty fields, undefined or null', async () => {
    const { dialog } = await openDetails([sparse], 'Utopia')

    expect(within(dialog).queryByRole('term')).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('definition')).not.toBeInTheDocument()
    expect(dialog.querySelector('.details__summary')).toBeNull()
    expect(dialog.textContent).not.toMatch(/undefined|null|NaN/)
    // Рік і рейтинг — обов'язкові поля: «—», як на картці
    expect(within(dialog).getAllByText('—')).toHaveLength(2)
    // Скрінрідер: «Rating not available»; видимий «—» між ними має aria-hidden
    expect(dialog.textContent).toMatch(/Rating\s*—\s*not available/)
  })

  it('closes with the close button', async () => {
    const { dialog } = await openDetails([full], 'Breaking Bad')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(dialog).not.toHaveAttribute('open')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes when the browser closes it on Escape', async () => {
    const { dialog } = await openDetails([full], 'Breaking Bad')
    // На Esc браузер сам закриває модальний <dialog> і надсилає close
    act(() => (dialog as HTMLDialogElement).close())
    expect(dialog).not.toHaveAttribute('open')
    expect(dialog).toBeEmptyDOMElement()
  })

  it('closes on a click outside the content, but not inside it', async () => {
    const { dialog } = await openDetails([full], 'Breaking Bad')

    const inside = within(dialog).getByText('Second part.')
    fireEvent.pointerDown(inside)
    fireEvent.click(inside)
    expect(dialog).toHaveAttribute('open')

    // Точка поза прямокутником вікна (у jsdom прямокутник нульовий, у точці 0,0)
    const outside = { clientX: -10, clientY: -10 }

    // Натискання всередині, відпускання на фоні (виділення тексту) — не закриває
    fireEvent.pointerDown(inside)
    fireEvent.click(dialog, outside)
    expect(dialog).toHaveAttribute('open')

    // target === dialog, але точка всередині вікна (рамка) — не закриває
    fireEvent.pointerDown(dialog, { clientX: 0, clientY: 0 })
    fireEvent.click(dialog, { clientX: 0, clientY: 0 })
    expect(dialog).toHaveAttribute('open')

    fireEvent.pointerDown(dialog, outside)
    fireEvent.click(dialog, outside)
    expect(dialog).not.toHaveAttribute('open')
  })

  it('returns focus to the card button even if the click did not focus it', async () => {
    // jsdom, як і Safari, не ставить фокус на кнопку від кліку мишею
    const { dialog } = await openDetails([full], 'Breaking Bad')
    const cardButton = screen.getByRole('button', { name: 'Breaking Bad' })
    expect(document.activeElement).not.toBe(cardButton)

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))

    expect(document.activeElement).toBe(cardButton)
  })

  it('opens again for another card after closing', async () => {
    const { dialog } = await openDetails([full, sparse], 'Breaking Bad')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))

    fireEvent.click(screen.getByRole('button', { name: 'Utopia' }))
    expect(screen.getByRole('dialog', { name: 'Utopia' })).toHaveAttribute('open')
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
