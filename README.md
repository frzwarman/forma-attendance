<picture>
  <source media="(prefers-color-scheme: dark)" srcset="demo/site/forma-logo-white.svg">
  <img src="demo/site/forma-logo.svg" alt="Forma" width="210">
</picture>

An event's guest book, live vote, prize draw and report, in one web page that guests open on their own phone.

![A dark hall. On the big screen four bands race while 87 phones in the crowd light up one by one; the last vote decides and the hall turns red.](docs/vote.webp)

**404** guests, about **2,000** check-ins, **108** phones in the vote, **54** of them in one minute. (The picture is the demo, an invented event.)

## Stand in the hall

```sh
npm ci
npm run demo   # builds it, then serves http://127.0.0.1:5101
```

The demo is this same app in English. The files of `demo/` take the place of the event's own, and `demo/site/backend.js` answers in the browser in place of the database. No server, no account, and nothing you type leaves the browser. `npm run demo:build` writes it to `dist-demo/`, a folder of static files, and fails if a real address is in it.

Everything here belongs to an invented event: the guests, the nine speakers, the rundown and the PDFs do not exist outside it. `node scripts/sample-event.mjs` draws the pictures. The app itself has run at real events; their data and branding are not in this repository.

## One phone, one vote

1. The first time a phone opens the vote it makes a random number of 16 bytes for itself, and keeps it.
2. The number goes with the ballot. A ballot's key in the database is the vote plus that number, so there is room for one. A second try, or a double tap, gets the first ballot back.
3. The big screen asks for the count every two seconds. Closing the vote waits for the ballots that are already on their way.

It counts phones, not people, which is enough to decide how to seat a room. The [database function](supabase/migrations/20261111000000_guestbook_evote.sql) and [its tests](tests/database/evote.test.mjs) run on a real Postgres with `npm run db:test`.

## Work on it

Expo Router on React Native Web, TanStack Query and Supabase. Start with [GETTING_STARTED.md](GETTING_STARTED.md). How every page works is in the [handbook](docs/HANDBOOK.md).
