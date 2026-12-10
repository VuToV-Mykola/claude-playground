export type ThemeChoice = 'light' | 'dark' | 'system'

// Та сама логіка читання продубльована в inline-скрипті index.html
const STORAGE_KEY = 'theme'

// Збережений вибір; немає, невідомий або сховище недоступне → 'system'
export function readThemeChoice(): ThemeChoice {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (value === 'light' || value === 'dark') return value
  } catch {
    // Сховище недоступне (напр. заблоковане) — діє тема ОС
  }
  return 'system'
}

// Явний вибір → data-theme на <html>; System → без атрибута, діє @media prefers-color-scheme
export function applyThemeChoice(choice: ThemeChoice): void {
  const root = document.documentElement
  if (choice === 'system') delete root.dataset.theme
  else root.dataset.theme = choice

  try {
    if (choice === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, choice)
  } catch {
    // Не вдалося зберегти: тема діє до перезавантаження
  }
}
