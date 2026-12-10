// Лише ті поля шоу, які потрібні каталогу (повний об'єкт див. GET /shows/:id)
export type Show = {
  id: number
  url: string
  name: string
  premiered: string | null
  weight: number
  rating: { average: number | null }
  image: { medium: string; original: string } | null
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

// Перша сторінка індексу шоу (до 250 шоу, ID 0–249)
export async function fetchShows(signal?: AbortSignal): Promise<Show[]> {
  let response: Response
  try {
    response = await fetch(`${API_URL}/shows?page=0`, { signal })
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
  return body as Show[]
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
