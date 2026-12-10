type Props = {
  error: string
  onRetry: () => void
  title?: string
}

export function ErrorMessage({
  error,
  onRetry,
  title = 'Could not load shows.',
}: Props) {
  return (
    <div className="error" role="alert">
      <p className="error__title">{title}</p>
      <p className="error__detail">{error}</p>
      <button type="button" className="error__button" onClick={onRetry}>
        Try again
      </button>
    </div>
  )
}
