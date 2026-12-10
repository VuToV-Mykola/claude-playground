import { useEffect, useState } from 'react'

// Повертає value лише після delay мс без змін.
// Порожній рядок — одразу, без таймера
export function useDebouncedValue(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value)

  // Скидаємо стан ще під час рендеру: наступний символ після очищення
  // не має повернути старе значення
  if (value === '' && debounced !== '') {
    setDebounced('')
  }

  useEffect(() => {
    if (value === '') return
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return value === '' ? '' : debounced
}
