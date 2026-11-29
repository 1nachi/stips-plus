# Stips+ Web

A browser client for [Stips](https://stips.co.il), ported from the Stips+ Android app in this repository. It is independent and unofficial.

## What this is

This is a core MVP web rewrite: sign-in, home feed, question threads, answering, asking, profiles, chats, notifications, and basic settings. It keeps the same JSON protocol and request shape the Android app uses, but it runs in a browser.

Stage 2 core parity polish includes: question edit with validation, answer deep links (`#answer-{id}`) and focus handling, notification grouping (new/earlier) with answer anchors, custom feeds (tag include/exclude, new/hot/mixed, week/month hot window, unanswered-only, reorder/edit/delete), pull-to-refresh on key screens, chat copy/retry/near-bottom auto-scroll, profile activity chart and thanks wall read/write/delete where endpoint support is confirmed, safer rich-text link rendering, and pagination guards against duplicate/empty pages.

Stage 2 blocker fixes in this branch: centered profile bio with Stips' trailing quote line, avatar click opens the full `l` photo, age/badges/active time appear above the bio, other-user profiles no longer reuse the signed-in user's My List, profile tabs follow Android (`Thanks` / `Activity`) with `ans.flower_for_user` answers, thanks/chat/pen-pal lists continue past their first page, chat threads load older history and poll newer messages, and a freshly posted question opens from the author's screen even before `omniobj GET` has it ready.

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

## Browsing

Feeds, chats, pen pals and profile lists load more automatically as you scroll. Turn this off in **Settings → Browsing** to use **Load more** buttons instead. Global search results show both tagged questions and matching people.

## Tests

```bash
npm run typecheck
npm test
npm run build
```
