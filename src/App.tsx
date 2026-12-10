import { useState } from 'react'
import { ErrorMessage } from './components/ErrorMessage'
import { SearchField } from './components/SearchField'
import { ShowCard } from './components/ShowCard'
import { SkeletonGrid } from './components/SkeletonGrid'
import { ThemeSwitcher } from './components/ThemeSwitcher'
import { useDebouncedValue } from './hooks/useDebouncedValue'
import { useShows, type ShowsState } from './hooks/useShows'
import './App.css'

// Текст постійного live-регіону: що оголосити скрінрідеру після завантаження
function statusText(state: ShowsState): string {
  if (state.status !== 'success') return ''
  const count = state.shows.length
  if (state.query === '') return `Showing top ${count} shows.`
  if (count === 0) return `No shows match “${state.query}”.`
  return `${count} ${count === 1 ? 'show' : 'shows'} found.`
}

function App() {
  const [query, setQuery] = useState('')
  // Непорожній запит іде через 300 мс після останнього символу, порожній — одразу
  const searchQuery = useDebouncedValue(query.trim(), 300)
  const { state, retry } = useShows(searchQuery)
  const noMatches = state.status === 'success' && state.shows.length === 0

  return (
    <div className="app">
      <ThemeSwitcher />
      <header className="header">
        <div className="header__inner">
          <div className="brand">
            <svg
              className="brand__icon"
              viewBox="0 0 24 24"
              width="36"
              height="36"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <rect x="2" y="7" width="20" height="14" rx="2" />
              <path d="m7 2 5 5 5-5" />
            </svg>
            <div>
              <h1 className="brand__title">TV Shows</h1>
              <p className="brand__subtitle">Popular shows from TVmaze</p>
            </div>
          </div>

          <SearchField value={query} onChange={setQuery} />
        </div>
      </header>

      <main className="page">
        {/* Постійний live-регіон: змінюється лише текст, тому скрінрідер його оголошує.
            Видимий лише «No shows match» */}
        <p className={noMatches ? 'empty' : 'visually-hidden'} role="status">
          {statusText(state)}
        </p>

        {state.status === 'loading' && <SkeletonGrid />}
        {state.status === 'error' && (
          <ErrorMessage
            error={state.error}
            onRetry={retry}
            title={state.query ? 'Search failed.' : undefined}
          />
        )}
        {state.status === 'success' && state.shows.length > 0 && (
          <ul className="grid">
            {state.shows.map((show) => (
              <ShowCard key={show.id} show={show} />
            ))}
          </ul>
        )}
      </main>

      <footer className="footer">
        <div className="footer__inner">
          <p>
            Data:{' '}
            <a href="https://www.tvmaze.com" target="_blank" rel="noopener noreferrer">
              TVmaze
            </a>{' '}
            ·{' '}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              CC BY-SA 4.0
            </a>
          </p>
          <p>Built with Vite and React.</p>
        </div>
      </footer>
    </div>
  )
}

export default App
