import { useEffect, useId, useRef, type MouseEvent } from 'react'
import { showDetails, summaryParagraphs, type ShowWithImage } from '../api/tvmaze'
import { ShowMeta } from './ShowCard'

type Props = {
  show: ShowWithImage | null
  onClose: () => void
}

export function ShowDetailsDialog({ show, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  // Де почалося натискання: закриваємо лише клік, що і почався, і закінчився на фоні
  // (інакше виділення тексту з виходом за край вікна теж закрило б його)
  const pressedOnBackdrop = useRef(false)
  const titleId = useId()

  // Вибране шоу → модальне вікно; Esc, утримання фокусу і фон дає браузер
  useEffect(() => {
    const dialog = dialogRef.current
    if (show && dialog && !dialog.open) dialog.showModal()
  }, [show])

  const close = () => dialogRef.current?.close()

  // Фон (::backdrop) належить самому <dialog>, тому клік по ньому має target === dialog.
  // Але target === dialog і на рамці вікна, тож додатково перевіряємо,
  // що точка лежить поза прямокутником вікна
  const isBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current
    if (!dialog || event.target !== dialog) return false
    const box = dialog.getBoundingClientRect()
    return (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
  }

  const paragraphs = show ? summaryParagraphs(show.summary) : []
  const rows = show ? showDetails(show) : []

  return (
    <dialog
      ref={dialogRef}
      className="details"
      aria-labelledby={titleId}
      // Подія close приходить і від Esc, і від кнопки, і від кліку по фону
      onClose={onClose}
      onPointerDown={(event) => {
        pressedOnBackdrop.current = isBackdrop(event)
      }}
      onClick={(event) => {
        if (pressedOnBackdrop.current && isBackdrop(event)) close()
        pressedOnBackdrop.current = false
      }}
    >
      {show && (
        // Смуга нульової висоти, що прилипає до верху вікна: × лишається видимою,
        // коли довгий вміст прокручено
        <div className="details__toolbar">
          <button type="button" className="details__close" onClick={close}>
            <span aria-hidden="true">×</span>
            <span className="visually-hidden">Close</span>
          </button>
        </div>
      )}
      {show && (
        <div className="details__inner">
          {/* alt="" — назву вже дає заголовок вікна */}
          <img
            className="details__poster"
            src={show.image.medium}
            alt=""
            loading="lazy"
            width={210}
            height={295}
          />

          <div className="details__body">
            <h2 id={titleId} className="details__title">
              {show.name}
            </h2>
            <ShowMeta show={show} className="details__meta" />

            {paragraphs.map((text, index) => (
              <p key={index} className="details__summary">
                {text}
              </p>
            ))}

            {rows.length > 0 && (
              <dl className="details__list">
                {rows.map(({ label, value }) => (
                  <div key={label} className="details__row">
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <a
              className="details__link"
              href={show.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              View on TVmaze
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </div>
        </div>
      )}
    </dialog>
  )
}
