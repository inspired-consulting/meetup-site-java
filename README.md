A small GitHub Pages site for our Java User Group (JUG) meetups.

## Editing events

Events live in [data/events.csv](data/events.csv) — open it in Excel, Numbers, or Google Sheets to add, remove, or update meetups. Columns:

- `id`: number of the meetup within its year, e.g. `jug-2027-01`. Never change it, even if the meetup moves to another date: calendar apps use it to recognise the event.
- `date`: YYYY-MM-DD
- `time`: e.g. `18:00–19:30` (with an en dash)
- `title`: the talk title, or a placeholder such as `JUG Colonia 2027/01`
- `speaker`: the speaker, or `TBD`
- `status`: `CONFIRMED`, `TENTATIVE` or `CANCELLED`. It only affects the calendar feed, not the website.
- `luma_online`, `luma_onsite`: the event's Luma links, empty until known

If a value contains a comma, wrap it in double quotes, e.g. `"Java 8, 11, and 17"`.

Each event gets its own detail page at `event.html?date=YYYY-MM-DD`, so the date must be unique. The Register button is shown only for the next upcoming meetup.

## Editing abstracts

An event's abstract goes in `data/abstracts/YYYY-MM-DD.md`, named after the event's date, e.g. `data/abstracts/2026-08-20.md`. Without a file, the detail page shows "Abstract coming soon." Supported Markdown: paragraphs separated by a blank line, a line break within a paragraph by ending the line with `\`, list items starting with `-`, `**bold**`, `*italic*` or `_italic_` (use `_italic_` inside bold: `**bold with _italic_**`) and `[links](https://…)`. The first paragraph is also used as the page description for search engines.

## Calendar feed

`https://jug-colonia.de/events.ics` is an iCal feed of all meetups, used by calendar apps and by iJUG's event dispatcher [Cindy](https://github.com/ijug-ev/cindy). Do not edit `events.ics` by hand: a [GitHub Action](.github/workflows/calendar.yml) regenerates it from the events and abstracts whenever they change on `main`. To cancel a meetup, set its `status` to `CANCELLED` instead of deleting the row.

To generate it locally (requires Node.js 24 or later):

```sh
node scripts/generate-ics.mjs
```

## Local testing

The page loads `data/events.csv` via `fetch()`, which browsers block when opening `index.html` directly as a `file://` URL. Serve the folder locally instead, e.g.:

```sh
python3 -m http.server 8000
```

then open `http://localhost:8000`.
