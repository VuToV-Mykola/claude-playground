import { useState, type ReactNode } from 'react'
import { applyThemeChoice, readThemeChoice, type ThemeChoice } from '../theme'

const ICON_PROPS = {
  viewBox: '0 0 24 24',
  width: 20,
  height: 20,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
} as const

const OPTIONS: { value: ThemeChoice; label: string; icon: ReactNode }[] = [
  {
    value: 'light',
    label: 'Light',
    icon: (
      <svg {...ICON_PROPS}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    ),
  },
  {
    value: 'dark',
    label: 'Dark',
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M20.5 14.1A8.5 8.5 0 1 1 9.9 3.5a6.5 6.5 0 0 0 10.6 10.6z" />
      </svg>
    ),
  },
  {
    value: 'system',
    label: 'System',
    icon: (
      <svg {...ICON_PROPS}>
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <path d="M8 21h8M12 17v4" />
      </svg>
    ),
  },
]

export function ThemeSwitcher() {
  // Початковий стан — з localStorage; data-theme уже поставив inline-скрипт index.html
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice)

  function select(next: ThemeChoice) {
    setChoice(next)
    applyThemeChoice(next)
  }

  return (
    <fieldset className="theme-switcher">
      <legend className="visually-hidden">Theme</legend>
      {OPTIONS.map(({ value, label, icon }) => (
        <label key={value} className="theme-switcher__option">
          {/* Нативні radio: Tab і стрілки працюють без додаткового коду */}
          <input
            className="theme-switcher__input"
            type="radio"
            name="theme"
            value={value}
            checked={choice === value}
            onChange={() => select(value)}
          />
          {icon}
          <span className="visually-hidden">{label}</span>
        </label>
      ))}
    </fieldset>
  )
}
