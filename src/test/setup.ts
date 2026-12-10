import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Без globals Testing Library не прибирає DOM сама
afterEach(() => {
  cleanup()
})

// jsdom не вміє модальних <dialog>: мінімальна заглушка showModal / close.
// Лише для unit-тестів; справжні Esc і клік по фону перевіряє src/ShowDetails.browser.test.tsx
// close, як у браузері, знімає open і надсилає подію close
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.open) return
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}
