import type { ShowWithImage } from '../api/tvmaze'

type Props = {
  show: ShowWithImage
  // opener — кнопка картки: на неї повертаємо фокус після закриття вікна
  onSelect: (show: ShowWithImage, opener: HTMLElement) => void
}

type MetaProps = {
  show: ShowWithImage
  className: string
}

// Рік і рейтинг; порожнє значення — «—». Спільне для картки і вікна деталей
export function ShowMeta({ show, className }: MetaProps) {
  const year = show.premiered?.slice(0, 4) ?? '—'
  const rating = show.rating.average?.toFixed(1) ?? null

  return (
    <p className={className}>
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
  )
}

export function ShowCard({ show, onSelect }: Props) {
  return (
    <li>
      {/* Кнопка в заголовку; її ::after накриває всю картку,
          тому клік будь-де по картці відкриває вікно деталей */}
      <article className="card">
        {/* alt="" — назву вже дає кнопка в заголовку, скрінрідер не читає її двічі */}
        <img
          className="card__poster"
          src={show.image.medium}
          alt=""
          loading="lazy"
          width={210}
          height={295}
        />
        <div className="card__body">
          <h2 className="card__title">
            <button
              type="button"
              className="card__button"
              aria-haspopup="dialog"
              onClick={(event) => onSelect(show, event.currentTarget)}
            >
              {show.name}
            </button>
          </h2>
          <ShowMeta show={show} className="card__meta" />
        </div>
      </article>
    </li>
  )
}
