import { TOP_SHOWS_COUNT } from '../api/tvmaze'

export function SkeletonGrid() {
  return (
    <div role="status" aria-busy="true">
      <span className="visually-hidden">Loading shows…</span>
      <ul className="grid" aria-hidden="true">
        {Array.from({ length: TOP_SHOWS_COUNT }, (_, i) => (
          <li key={i} className="skeleton">
            <div className="skeleton__poster" />
            <div className="skeleton__line" />
            <div className="skeleton__line skeleton__line--short" />
          </li>
        ))}
      </ul>
    </div>
  )
}
