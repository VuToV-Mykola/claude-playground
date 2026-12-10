import type { ShowWithImage } from '../api/tvmaze'

type Props = { show: ShowWithImage }

export function ShowCard({ show }: Props) {
  const year = show.premiered?.slice(0, 4) ?? '—'
  const rating = show.rating.average?.toFixed(1) ?? null

  return (
    <li>
      <a
        className="card"
        href={show.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        <img
          className="card__poster"
          src={show.image.medium}
          alt={show.name}
          loading="lazy"
          width={210}
          height={295}
        />
        <div className="card__body">
          <h2 className="card__title">{show.name}</h2>
          <p className="card__meta">
            <span className="card__year">{year}</span>
            {/* Скрінрідер читає «Rating 8.7» або «Rating not available»;
                зірку і «—» бачать лише очима */}
            <span className="card__rating">
              <span aria-hidden="true">★ </span>
              <span className="visually-hidden">Rating </span>
              {rating ?? (
                <>
                  <span aria-hidden="true">—</span>
                  <span className="visually-hidden">not available</span>
                </>
              )}
            </span>
          </p>
        </div>
      </a>
    </li>
  )
}
