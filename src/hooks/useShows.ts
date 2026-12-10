import { useCallback, useEffect, useState } from 'react'
import {
  fetchShows,
  filterByName,
  NO_SHOWS_MESSAGE,
  searchShows,
  selectTopShows,
  type ShowWithImage,
} from '../api/tvmaze'

export type ShowsState =
  | { status: 'loading' }
  | { status: 'error'; error: string; query: string }
  | { status: 'success'; shows: ShowWithImage[]; query: string }

// Результат прив'язаний до запуску (id), для якого його отримано
type Result =
  | { status: 'success'; shows: ShowWithImage[]; query: string; id: number }
  | { status: 'error'; error: string; query: string; id: number }

const LOADING: ShowsState = { status: 'loading' }

// query: '' — топ-20; інакше — пошук за назвою через API
export function useShows(query: string) {
  // Зміна лічильника перезапускає запит — так працює «Try again»
  const [attempt, setAttempt] = useState(0)
  // Поточний запуск: новий id при кожній зміні query або attempt.
  // Результат старішого запуску не показуємо, навіть для того самого
  // рядка запиту (game → gam → game)
  const [run, setRun] = useState({ query, attempt, id: 0 })
  if (run.query !== query || run.attempt !== attempt) {
    setRun({ query, attempt, id: run.id + 1 })
  }
  const [result, setResult] = useState<Result | null>(null)
  // Успішно завантажений топ-20 до перезавантаження сторінки; помилки не кешуємо
  const [topShows, setTopShows] = useState<ShowWithImage[] | null>(null)
  const useCachedTop = run.query === '' && topShows !== null

  useEffect(() => {
    // Топ-20 уже є — без запиту і skeleton
    if (useCachedTop) return

    const { query, id } = run
    const controller = new AbortController()

    const request = query
      ? searchShows(query, controller.signal).then((shows) =>
          // API шукає нечітко: лишаємо лише назви з підрядком запиту
          selectTopShows(filterByName(shows, query)),
        )
      : fetchShows(controller.signal).then((shows) => {
          const top = selectTopShows(shows)
          // Порожній топ показуємо як помилку з кнопкою повтору,
          // а не як порожню сторінку
          if (top.length === 0) throw new Error(NO_SHOWS_MESSAGE)
          return top
        })

    request
      .then((shows) => {
        if (query === '') setTopShows(shows)
        setResult({ status: 'success', shows, query, id })
      })
      .catch((error: unknown) => {
        // Скасований запит (новий запит, розмонтування, StrictMode) — не помилка
        if (controller.signal.aborted) return
        setResult({
          status: 'error',
          error: error instanceof Error ? error.message : String(error),
          query,
          id,
        })
      })

    return () => controller.abort()
  }, [run, useCachedTop])

  const retry = useCallback(() => {
    setAttempt((n) => n + 1)
  }, [])

  let state: ShowsState = LOADING
  if (useCachedTop) {
    state = { status: 'success', shows: topShows, query: '' }
  } else if (result?.id === run.id) {
    // Поки немає результату саме для цього запуску — показуємо завантаження
    state = result
  }

  return { state, retry }
}
