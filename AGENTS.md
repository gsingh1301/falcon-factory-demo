# Rules for coding agents

This repo is a dummy "trips" service used to demo the Falcon software factory. Every change is made from a Linear ticket (team LOG) and arrives as a pull request.

## Always
- Change **only the files the ticket lists**. The publish step refuses a PR that touches any other file.
- Never edit `package.json`, `package-lock.json`, `README.md` or anything under `.github/`.
- Add no new dependencies. Use Express 5 (already installed) and Node's built-in `node:test`.
- `npm test` must pass before you finish.
- A ticket that adds or changes a user-facing page or journey also updates `docs/feature-map.md` and adds or updates the journey's spec in `e2e/` (titles start with the journey ID). Run `npm run e2e` if the sandbox has the Playwright browser; PR Review Agent C runs it on every PR. Ticket writers: list those files on the ticket's Files line. If the Files line leaves them out, don't touch them.
- Keep the code small and plain: ES modules, no build step, no frameworks in `public/`.

## Layout
- `src/app.js`: the Express app (JSON body parsing, static files from `public/`, `/health`).
- `src/server.js`: starts the app on `PORT` (default 3000).
- `public/`: static pages, served at `/`.
- `test/`: one `*.test.js` file per feature, in the style of `test/health.test.js` (start the app on port 0, call it with `fetch`, close it).
- `docs/feature-map.md`: every page and user journey (IDs like `J-AUTH-SIGNUP`) and the `e2e/*.spec.mjs` that covers it (Playwright, helpers in `e2e/helpers.mjs`).

## Branches and PRs
- Branch: `log-<n>-<short-slug>`; PR title: `LOG-<n>: <ticket title>`. Either one links the PR to the Linear ticket.
