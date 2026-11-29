# Stips+ Web

A browser client for [Stips](https://stips.co.il), ported from the Stips+ Android app in this repository. It is independent and unofficial.

## What this is

This is a core MVP web rewrite: sign-in, home feed, question threads, answering, asking, profiles, chats, notifications, and basic settings. It keeps the same JSON protocol and request shape the Android app uses, but it runs in a browser.

Current Stage 2 polish includes question edit, answer deep links (`#answer-{id}`), notification grouping (new/earlier), custom feeds with tag include/exclude/order/window filters, pull-to-refresh on key screens, chat copy/retry and near-bottom auto-scroll, and profile thanks wall read/write/delete where supported by Stips endpoints.

## Running locally

```bash
cd webapp
npm install
npm run dev
```

The dev server proxies `/stips/*` to `https://stips.co.il/*` and adds the required `Referer` and `User-Agent` headers. Nothing is logged or stored by the relay.

For a local production build:

```bash
npm run build
npm start
```

`npm start` serves `dist/` and relays `/stips/*` through `server/relay.mjs`.

## Why there is a relay

Browsers cannot call Stips directly: Stips does not send CORS headers, and browser JavaScript cannot set `Referer`/`User-Agent` or control cross-origin ASP session cookies the same way the Android app does. The relay is local/stateless and only forwards requests.

This keeps the same privacy promise as the Android app: no shared middle server by default, no analytics, no password storage, no logs/stored sessions in the relay.

## Session and security

- Passwords are never stored.
- The auth token is kept in memory and `sessionStorage` only, never `localStorage`.
- This is weaker than Android Keystore; closing the tab forgets the session.

## Demo mode

Settings includes a demo mode that uses bundled JSON fixtures from this repo. It makes no requests to Stips.

## Tests

```bash
npm run typecheck
npm test
npm run build
```
