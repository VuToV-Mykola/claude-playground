# TV Shows catalog

Live demo: https://vutov-mykola.github.io/claude-playground/

A single-page catalog of TV shows built with Vite, React, TypeScript and plain CSS.

The page loads the first page of the [TVmaze](https://www.tvmaze.com/api) show index
(`GET /shows?page=0`) and shows the top 20 shows as cards with a poster, name,
premiere year and rating.

- Shows without an image are excluded.
- A search field above the catalog searches TVmaze by name (`GET /search/shows?q=`,
  300 ms after the last keystroke). Only shows whose name contains the query
  (ignoring case and diacritics) are shown; if there are none, a "No shows match"
  message is shown. TVmaze returns at most 10 fuzzy matches, so the search shows
  up to 10 shows and can miss others whose name contains the query.
- Clearing the search shows the top 20 again at once, from memory, without a new request.
- Order: `weight` descending, then rating descending (missing rating last), then `id` ascending.
- While data loads, skeleton cards are shown.
- If the request fails, an error message with a **Try again** button is shown.
- Clicking a card opens a dialog with the show details: poster, name, year, rating
  and, when the data has them, the summary (without HTML tags), genres, status,
  episode runtime (`runtime`, or `averageRuntime` if it is missing), network and
  web channel. Empty fields are not shown. The dialog links to the show page on
  TVmaze and closes with the × button, Escape or a click outside it. The data
  comes from the same responses as the cards, without extra requests.
- A theme switcher in the top right corner offers Light, Dark and System (the OS
  setting, used by default). The choice is saved in `localStorage` and kept after reload.

## Requirements

- Node.js 22 or later

## Scripts

Before the first test run, download the browser for the browser tests:
`npx playwright install chromium`.

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the dev server at http://localhost:5173 |
| `npm run test` | Run unit tests (Vitest + Testing Library, jsdom) and browser tests (`*.browser.test.tsx`, Vitest browser mode in headless Chromium via Playwright) |
| `npm run lint` | Run Oxlint |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `https://api.tvmaze.com` | Base URL of the TVmaze API. An empty value uses the default; a trailing slash is removed. |

Copy `.env.example` to `.env` to override it. `.env` files are git-ignored.

## Data and license

Show data comes from the [TVmaze API](https://www.tvmaze.com/api) and is licensed
under [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/). The page footer
links back to TVmaze, and each show's details dialog links to the show page on TVmaze.
