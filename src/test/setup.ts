import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Без globals Testing Library не прибирає DOM сама
afterEach(() => {
  cleanup()
})
