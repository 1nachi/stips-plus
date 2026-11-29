# Stips+ Web: CORS / browser-access report

## Summary

The Stips+ webapp cannot call `https://stips.co.il/api/*` directly from browser JavaScript. This is not a bug in the webapp request format; it is a browser security boundary. The webapp solves it by sending same-origin requests to `/stips/*`, which are forwarded by a local/stateless relay to `https://stips.co.il/*`.

The relay is intentionally local/self-hosted by default. It does not log, cache, or persist sessions, and it is not meant to become a shared public middle server.

## Why direct browser calls fail

### 1. No CORS response headers

When a web page running on one origin (for example `http://localhost:5173`) tries to `fetch()` another origin (`https://stips.co.il`), the browser enforces Cross-Origin Resource Sharing (CORS). Unless Stips responds with appropriate headers such as `Access-Control-Allow-Origin`, the browser blocks JavaScript from reading the response.

This applies even when the HTTP request itself would succeed outside the browser. CORS is a browser-side read restriction.

### 2. Browser-forbidden request headers

The Android app can set headers that identify the client request shape, including `Referer` and `User-Agent`. Browser JavaScript cannot set these safely/fully; `Referer` and `User-Agent` are forbidden/request-controlled headers. A browser-only client therefore cannot exactly reproduce that part of the Android request environment.

### 3. Cross-origin cookie/session behavior

Stips uses normal web session behavior (ASP cookies) alongside the JSON API/token flow used by the app. In a browser, cross-origin cookies are subject to cookie attributes (`SameSite`, `Secure`, `Domain`, `Path`) and browser third-party/cross-site rules. A direct cross-origin browser client cannot reliably control or observe this the same way the Android client can.

## Why a normal “CORS proxy” is not the right default

A generic public CORS proxy would technically move the request off the browser origin, but it creates the wrong trust model for this project:

- it puts a third-party server in the middle of Stips requests;
- it can observe traffic/metadata;
- it may share one outbound IP for many users;
- it adds availability/privacy risk.

For Stips+, the default is a local or self-hosted stateless relay, matching the project’s privacy expectations.

## Implemented solution

### Dev mode: Vite proxy

File: `webapp/vite.config.ts`

- Browser calls `/stips/...` on the Vite dev server (same origin).
- Vite proxies to `https://stips.co.il/...`.
- Proxy sets:
  - `Referer: https://stips.co.il/`
  - `User-Agent: StipsPlus/0.1 (Web; unofficial; +https://github.com/EyalShimshi/stips-plus)`
- Proxy removes `Origin` before forwarding.
- `Set-Cookie` is rewritten to remove `Domain`, `Secure`, and `SameSite` attributes so localhost can store the cookie during local development.

### Local/prod mode: Node relay

File: `webapp/server/relay.mjs`

- Serves the built webapp (`webapp/dist`).
- For paths starting with `/stips/`, forwards the request to `https://stips.co.il/<path>`.
- Forwards selected request headers (`accept`, `content-type`, `cookie`, `cache-control`).
- Sets `Referer` and honest `User-Agent`.
- Uses `fetch` with `redirect: 'manual'` and a 30s timeout.
- Rewrites `Set-Cookie` for localhost/local use by stripping `Domain`/`Secure`/`SameSite`.
- Returns upstream status/body/headers, excluding hop-by-hop/encoding headers.
- No request logging, no cache, no session persistence.

## Request flow

```text
Browser (webapp)
  -> GET/POST /stips/api/...
     same origin, no browser CORS failure

Vite dev proxy or local relay
  -> https://stips.co.il/api/...
     adds Referer/User-Agent
     forwards body/cookies

Stips
  -> response + optional Set-Cookie

Relay/proxy
  -> rewrites Set-Cookie for local browser use
  -> returns response to browser
```

## Security/privacy properties

- **Stateless:** no session DB, no request log, no cache.
- **Local by default:** run by the user on their machine; can be self-hosted.
- **No password storage:** auth token is kept in memory + `sessionStorage` only; passwords are never stored.
- **Honest UA:** identifies as StipsPlus web/unofficial, not an Android/browser spoof for evasion.
- **No anti-bot evasion:** no CAPTCHA bypass, no Cloudflare evasion, no IP rotation.

## Tradeoffs / limitations

- **Local relay required:** static hosting alone is not enough for real Stips requests.
- **Cookie rewrite is local-dev oriented:** removing `Secure`/`SameSite` is acceptable for localhost; a production self-hosted HTTPS deployment should preserve appropriate secure cookie semantics.
- **Browser session weaker than Android Keystore:** `sessionStorage` is safer than `localStorage`, but not equivalent to Android Keystore.
- **Shared public relay discouraged:** it changes the threat model and should not be the default project recommendation.

## Possible future hardening

1. Make cookie rewriting environment-aware: localhost/dev only; preserve `Secure` and sane `SameSite` for HTTPS deployments.
2. Add an explicit allowlist for upstream paths/methods if the relay surface should be narrower.
3. Add deployment docs for self-hosting behind HTTPS (reverse proxy, origin restrictions, rate limiting at infra level without logging bodies/tokens).
4. Add automated tests around relay header/cookie behavior and forbidden-path handling.

## Files involved

- `webapp/vite.config.ts` - dev proxy / CORS workaround in development.
- `webapp/server/relay.mjs` - local stateless relay for built app.
- `webapp/src/api/protocol.ts` - webapp calls `/stips/*` using the same Stips JSON protocol shape.
- `webapp/src/api/session.ts` - token kept in memory + `sessionStorage`.
- `webapp/README.md` - user-facing explanation.
