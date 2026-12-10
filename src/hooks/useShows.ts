import { useCallback, useEffect, useState } from 'react'
import {
  fetchShows,
  NO_SHOWS_MESSAGE,
  selectTopShows,
  type ShowWithImage,
} from '../api/tvmaze'

export type ShowsState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'success'; shows: ShowWithImage[] }

export function useShows() {
  const [state, setState] = useState<ShowsState>({ status: 'loading' })
  // Зміна лічильника перезапускає ефект — так працює «Try again»
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    fetchShows(controller.signal)
      .then((shows) => {
        const top = selectTopShows(shows)
        // Порожній результат показуємо як помилку з кнопкою повтору,
        // а не як порожню сторінку
        if (top.length === 0) throw new Error(NO_SHOWS_MESSAGE)
        setState({ status: 'success', shows: top })
      })
      .catch((error: unknown) => {
        // Скасований запит (розмонтування, StrictMode) — не помилка для користувача
        if (controller.signal.aborted) return
        setState({
          status: 'error',
          error: error instanceof Error ? error.message : String(error),
        })
      })

    return () => controller.abort()
  }, [attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  return { state, retry }
}
