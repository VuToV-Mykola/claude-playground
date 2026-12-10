// Браузерні тести вікна деталей: справжній Chromium, справжні CSS, <dialog>, Esc і фон.
// jsdom цього не вміє (див. заглушку в src/test/setup.ts)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import App from './App'
import { summaryParagraphs, type Show } from './api/tvmaze'
import './index.css'

// Постер без мережі: SVG 210×295
const POSTER =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="210" height="295"><rect width="210" height="295" fill="gray"/></svg>',
  )

const show: Show = {
  id: 1,
  url: 'https://www.tvmaze.com/shows/1',
  name: 'Breaking Bad',
  premiered: '2008-01-20',
  weight: 100,
  rating: { average: 9.2 },
  image: { medium: POSTER, original: POSTER },
  summary: '<p><b>Breaking Bad</b> follows Walter White.</p>',
  genres: ['Drama', 'Crime'],
  status: 'Ended',
  runtime: 60,
  averageRuntime: 60,
  network: { name: 'AMC' },
  webChannel: null,
}

async function renderApp() {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify([show]), {
          headers: { 'Content-Type': 'application/json' },
        }),
    ),
  )
  const screen = await render(<App />)
  await expect.element(screen.getByRole('button', { name: 'Breaking Bad' })).toBeVisible()
  return screen
}

type Screen = Awaited<ReturnType<typeof renderApp>>

async function openDialog(screen: Screen) {
  await screen.getByRole('button', { name: 'Breaking Bad' }).click()
  const dialog = screen.getByRole('dialog', { name: 'Breaking Bad' })
  await expect.element(dialog).toBeVisible()
  return dialog
}

function isOpen() {
  return document.querySelector<HTMLDialogElement>('dialog.details')?.open ?? false
}

beforeEach(async () => {
  await page.viewport(1280, 800)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Card', () => {
  it('opens the dialog on a click on the poster and on the year', async () => {
    const screen = await renderApp()
    const card = screen.getByRole('listitem')
    const cardBox = card.element().getBoundingClientRect()

    // Точка всередині елемента картки — як position відносно картки
    const pointIn = (selector: string) => {
      const box = card.element().querySelector(selector)!.getBoundingClientRect()
      return {
        x: Math.round(box.left + box.width / 2 - cardBox.left),
        y: Math.round(box.top + box.height / 2 - cardBox.top),
      }
    }

    for (const selector of ['.card__poster', '.card__year']) {
      const point = pointIn(selector)
      // У цій точці зверху лежить ::after кнопки, а не постер чи рік
      const hit = document.elementFromPoint(cardBox.left + point.x, cardBox.top + point.y)
      expect(hit?.classList.contains('card__button')).toBe(true)

      await card.click({ position: point })
      await expect.poll(isOpen).toBe(true)
      await userEvent.keyboard('{Escape}')
      await expect.poll(isOpen).toBe(false)
    }
  })

  it('outlines the whole card when its button gets keyboard focus', async () => {
    const screen = await renderApp()
    await screen.getByRole('searchbox').click()
    await userEvent.tab()

    const button = screen.getByRole('button', { name: 'Breaking Bad' }).element()
    expect(document.activeElement).toBe(button)
    const style = getComputedStyle(button.closest('.card')!)
    expect(style.outlineStyle).toBe('solid')
    expect(style.outlineWidth).toBe('3px')
  })
})

describe('Dialog', () => {
  it('closes on Escape and returns focus to the card', async () => {
    const screen = await renderApp()
    await openDialog(screen)
    expect(document.activeElement?.classList.contains('details__close')).toBe(true)

    await userEvent.keyboard('{Escape}')

    await expect.poll(isOpen).toBe(false)
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Breaking Bad' }).element(),
    )
  })

  it('closes on a click on the backdrop, but not on a click inside', async () => {
    const screen = await renderApp()
    const dialog = await openDialog(screen)

    // Текст, рамка 1 px і заокруглений кут — усе це вікно, а не фон.
    // На рамці і в куті target теж === dialog; force — бо Playwright вважає
    // ці точки перекритими самим вікном
    const width = Math.round(dialog.element().getBoundingClientRect().width)
    await screen.getByText('Breaking Bad follows Walter White.').click()
    await dialog.click({ position: { x: width / 2, y: 0 }, force: true })
    await dialog.click({ position: { x: 2, y: 2 }, force: true })
    expect(isOpen()).toBe(true)

    // Точка поза вікном: на ній лише ::backdrop, який належить <dialog>.
    // force — без перевірки Playwright, що точка всередині елемента
    const box = dialog.element().getBoundingClientRect()
    expect(document.elementFromPoint(box.left - 10, box.top - 10)).toBe(dialog.element())
    await dialog.click({ position: { x: -10, y: -10 }, force: true })

    await expect.poll(isOpen).toBe(false)
  })

  it('keeps the close button visible after scrolling a long dialog on a phone', async () => {
    await page.viewport(360, 740)
    show.summary = '<p>' + 'A long summary sentence. '.repeat(120) + '</p>'
    try {
      const screen = await renderApp()
      const dialog = await openDialog(screen)
      const element = dialog.element()
      expect(element.scrollHeight).toBeGreaterThan(element.clientHeight)

      element.scrollTop = element.scrollHeight
      await expect.poll(() => element.scrollTop).toBeGreaterThan(0)

      const close = screen.getByRole('button', { name: 'Close' }).element()
      const box = close.getBoundingClientRect()
      const dialogBox = element.getBoundingClientRect()
      expect(box.top).toBeGreaterThanOrEqual(dialogBox.top)
      expect(box.bottom).toBeLessThanOrEqual(dialogBox.bottom)
      // Кнопку видно, а не перекрито текстом
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      expect(close.contains(hit)).toBe(true)

      await screen.getByRole('button', { name: 'Close' }).click()
      await expect.poll(isOpen).toBe(false)
    } finally {
      show.summary = '<p><b>Breaking Bad</b> follows Walter White.</p>'
    }
  })

  it('stacks the poster above the text up to 768px, without horizontal scroll', async () => {
    await page.viewport(360, 740)
    const screen = await renderApp()
    const dialog = await openDialog(screen)

    const poster = document.querySelector('.details__poster')!.getBoundingClientRect()
    const title = document.querySelector('.details__title')!.getBoundingClientRect()
    expect(poster.bottom).toBeLessThanOrEqual(title.top)
    expect(dialog.element().getBoundingClientRect().width).toBeLessThanOrEqual(360 - 24)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
  })

  it('puts the poster to the left of the text from 768px', async () => {
    const screen = await renderApp()
    const dialog = await openDialog(screen)

    const poster = document.querySelector('.details__poster')!.getBoundingClientRect()
    const body = document.querySelector('.details__body')!.getBoundingClientRect()
    expect(poster.right).toBeLessThanOrEqual(body.left)
    expect(poster.top).toBe(body.top)
    expect(dialog.element().getBoundingClientRect().width).toBe(720)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(1280)
  })
})

describe('summaryParagraphs in a real browser', () => {
  it('does not run scripts or load images from the summary', async () => {
    const win = window as Window & { __summaryRan?: number }
    const imageUrl = `${location.origin}/summary-image-should-not-load.png`
    const html =
      `<p>A &amp; B<img src="${imageUrl}" onerror="window.__summaryRan = 1"></p>` +
      '<script>window.__summaryRan = 2</script><p>Second</p>'

    expect(summaryParagraphs(html)).toEqual(['A & B', 'Second'])

    // Даємо браузеру час: якби картинка вантажилась, onerror спрацював би
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(win.__summaryRan).toBeUndefined()
    expect(performance.getEntriesByName(imageUrl)).toHaveLength(0)
  })
})
