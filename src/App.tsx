import { ErrorMessage } from './components/ErrorMessage'
import { ShowCard } from './components/ShowCard'
import { SkeletonGrid } from './components/SkeletonGrid'
import { useShows } from './hooks/useShows'
import './App.css'

function App() {
  const { state, retry } = useShows()

  return (
    <div className="page">
      <header className="header">
        <h1>TV Shows</h1>
      </header>

      <main>
        {state.status === 'loading' && <SkeletonGrid />}
        {state.status === 'error' && (
          <ErrorMessage error={state.error} onRetry={retry} />
        )}
        {state.status === 'success' && (
          <ul className="grid">
            {state.shows.map((show) => (
              <ShowCard key={show.id} show={show} />
            ))}
          </ul>
        )}
      </main>

      <footer className="footer">
        Data:{' '}
        <a href="https://www.tvmaze.com" target="_blank" rel="noopener noreferrer">
          TVmaze
        </a>{' '}
        (CC BY-SA)
      </footer>
    </div>
  )
}

export default App
