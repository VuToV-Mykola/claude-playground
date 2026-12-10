// Лише ті поля шоу, які потрібні каталогу (повний об'єкт див. GET /shows/:id)
export type Show = {
  id: number
  url: string
  name: string
  premiered: string | null
  weight: number
  rating: { average: number | null }
  image: { medium: string; original: string } | null
  // Поля вікна деталей; кожне може бути порожнім
  summary: string | null
  genres: string[]
  status: string
  runtime: number | null
  averageRuntime: number | null
  network: { name: string } | null
  webChannel: { name: string } | null
}

// Шоу, у якого точно є картинка
export type ShowWithImage = Show & { image: NonNullable<Show['image']> }

export const TOP_SHOWS_COUNT = 20

export const NETWORK_ERROR_MESSAGE = 'Network error. Check your connection.'
export const UNEXPECTED_RESPONSE_MESSAGE = 'Unexpected response from server.'
export const NO_SHOWS_MESSAGE = 'No shows to display.'

export const DEFAULT_API_URL = 'https://api.tvmaze.com'

// Порожнє значення або лише пробіли — як відсутнє; слеші в кінці прибираємо,
// щоб не отримати «//shows»
export function resolveApiUrl(raw: string | undefined): string {
  return raw?.trim().replace(/\/+$/, '') || DEFAULT_API_URL
}

const API_URL = resolveApiUrl(import.meta.env.VITE_API_URL)

// Спільний GET для ендпоінтів, що повертають JSON-масив
async function fetchJson(path: string, signal?: AbortSignal): Promise<unknown[]> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, { signal })
  } catch (error) {
    // fetch кидає TypeError, коли відповіді немає або браузер її заблокував
    // (офлайн, DNS, CORS); причину браузер сторінці не розкриває.
    // Скасування (AbortError) — це DOMException, його пропускаємо далі як є.
    if (error instanceof TypeError) {
      throw new Error(NETWORK_ERROR_MESSAGE, { cause: error })
    }
    throw error
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }

  let body: unknown
  try {
    body = await response.json()
  } catch (error) {
    // Скасування під час читання тіла — не помилка відповіді
    if (signal?.aborted) throw error
    // Тіло не JSON (напр. HTML від проксі)
    throw new Error(UNEXPECTED_RESPONSE_MESSAGE, { cause: error })
  }
  if (!Array.isArray(body)) {
    throw new Error(UNEXPECTED_RESPONSE_MESSAGE)
  }
  return body
}

// Перша сторінка індексу шоу (до 250 шоу, ID 0–249)
export async function fetchShows(signal?: AbortSignal): Promise<Show[]> {
  return (await fetchJson('/shows?page=0', signal)) as Show[]
}

// Запис відповіді /search/shows: шоу + оцінка релевантності
type SearchResult = { score: number; show: Show }

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

// Поля шоу, які читають сортування і картка
function isShow(value: unknown): value is Show {
  return (
    isObject(value) &&
    typeof value.name === 'string' &&
    typeof value.weight === 'number' &&
    isObject(value.rating) &&
    (value.image === null || isObject(value.image))
  )
}

// Запис пошуку: об'єкт з коректним шоу в полі show
function isSearchResult(item: unknown): item is SearchResult {
  return isObject(item) && isShow(item.show)
}

// Нечіткий пошук TVmaze за назвою (до 10 шоу)
export async function searchShows(
  query: string,
  signal?: AbortSignal,
): Promise<Show[]> {
  const results = await fetchJson(
    `/search/shows?q=${encodeURIComponent(query)}`,
    signal,
  )
  return results.map((result) => {
    // Зіпсований запис — помилка відповіді, а не TypeError далі в коді
    if (!isSearchResult(result)) {
      throw new Error(UNEXPECTED_RESPONSE_MESSAGE)
    }
    return result.show
  })
}

// Для порівняння: без регістру і без діакритики (é → e)
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

// Лише шоу, назва яких містить запит
// (без регістру, без діакритики, без крайніх пробілів)
export function filterByName<T extends Pick<Show, 'name'>>(
  shows: T[],
  query: string,
): T[] {
  const needle = fold(query.trim())
  return shows.filter((show) => fold(show.name).includes(needle))
}

// Топ шоу: без картинки — відкидаємо; weight ↓, рейтинг ↓ (null в кінці), id ↑
export function selectTopShows(
  shows: Show[],
  count: number = TOP_SHOWS_COUNT,
): ShowWithImage[] {
  return shows
    .filter((show): show is ShowWithImage => show.image !== null)
    .sort(
      (a, b) =>
        b.weight - a.weight ||
        (b.rating.average ?? -1) - (a.rating.average ?? -1) ||
        a.id - b.id,
    )
    .slice(0, count)
}

// Теги, що починають новий абзац; решта (b, i, a, span…) — частина рядка
const BLOCK_TAGS = new Set([
  'P', 'DIV', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'TABLE', 'TR', 'TD', 'TH', 'DL', 'DT', 'DD', 'SECTION', 'ARTICLE', 'PRE', 'HR',
])

// Теги, текст яких не є текстом опису (код, стилі) — пропускаємо повністю
const SKIPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT'])

// Опис без HTML-тегів: кожен блок (<p>, <li>…) і кожен текст між блоками —
// окремий абзац, у порядку появи; порожні відкидаємо.
// DOMParser не виконує скрипти і не вантажить картинки, а &amp; перетворює на &
export function summaryParagraphs(html: string | null | undefined): string[] {
  if (typeof html !== 'string' || html.trim() === '') return []
  const body = new DOMParser().parseFromString(html, 'text/html').body
  // textContent пропускає <br> без пробілу: «a<br>b» дало б «ab»
  body.querySelectorAll('br').forEach((br) => br.replaceWith(' '))

  const paragraphs: string[] = []
  let run = ''
  const flush = () => {
    const text = run.replace(/\s+/g, ' ').trim()
    if (text !== '') paragraphs.push(text)
    run = ''
  }
  // Текст і рядкові теги додаємо до поточного абзацу; блок закриває його
  // і розбирається так само рекурсивно (список → окремі пункти)
  const walk = (parent: Node) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node instanceof Element && SKIPPED_TAGS.has(node.tagName)) {
        continue
      } else if (node instanceof Element && BLOCK_TAGS.has(node.tagName)) {
        flush()
        walk(node)
        flush()
      } else if (node instanceof Element) {
        walk(node)
      } else if (node.nodeType === Node.TEXT_NODE) {
        run += node.textContent ?? ''
      }
    }
  }
  walk(body)
  flush()
  return paragraphs
}

export type DetailRow = { label: string; value: string }

// Непорожній рядок або null (захист і від undefined, і від чужого типу)
function nonEmptyText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

function positiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

function channelName(channel: unknown): string | null {
  return isObject(channel) ? nonEmptyText(channel.name) : null
}

// Рядки «підпис — значення» для вікна; рядок без значення не потрапляє в список
export function showDetails(show: Show): DetailRow[] {
  const genres = Array.isArray(show.genres)
    ? show.genres.map(nonEmptyText).filter((genre) => genre !== null)
    : []
  const runtime = positiveNumber(show.runtime) ?? positiveNumber(show.averageRuntime)

  const rows: [string, string | null][] = [
    ['Genres', genres.length > 0 ? genres.join(', ') : null],
    ['Status', nonEmptyText(show.status)],
    ['Runtime', runtime === null ? null : `${runtime} min`],
    ['Network', channelName(show.network)],
    ['Web channel', channelName(show.webChannel)],
  ]
  return rows
    .filter((row): row is [string, string] => row[1] !== null)
    .map(([label, value]) => ({ label, value }))
}
