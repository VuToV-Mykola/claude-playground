type Props = {
  value: string
  onChange: (value: string) => void
}

const SEARCH_HINT = 'Searches TVmaze and shows up to 10 matches.'

export function SearchField({ value, onChange }: Props) {
  // Підказка про ліміт API — лише коли є запит
  const showHint = value.trim() !== ''

  return (
    <search className="search">
      <label className="search__label" htmlFor="show-search">
        Search shows by name
      </label>
      <input
        id="show-search"
        className="search__input"
        type="search"
        placeholder="e.g. Breaking Bad"
        autoComplete="off"
        aria-describedby={showHint ? 'show-search-hint' : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {showHint && (
        <p id="show-search-hint" className="search__hint">
          {SEARCH_HINT}
        </p>
      )}
    </search>
  )
}
