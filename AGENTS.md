# Rules for coding agents

This repo is a dummy "trips" service used to demo the Falcon software factory. Every change is made from a Linear ticket (team LOG) and arrives as a pull request.

## Always
- Change **only the files the ticket lists**. The publish step refuses a PR that touches any other file.
- Never edit `package.json`, `package-lock.json`, `README.md` or anything under `.github/`.
- Add no new dependencies. Use Express 5 (already installed) and Node's built-in `node:test`.
- `npm test` must pass before you finish.
- Keep the code small and plain: ES modules, no build step, no frameworks in `public/`.

## Layout
- `src/app.js`: the Express app (JSON body parsing, static files from `public/`, `/health`).
- `src/server.js`: starts the app on `PORT` (default 3000).
- `public/`: static pages, served at `/`.
- `test/`: one `*.test.js` file per feature, in the style of `test/health.test.js` (start the app on port 0, call it with `fetch`, close it).

## Branches and PRs
- Branch: `log-<n>-<short-slug>`; PR title: `LOG-<n>: <ticket title>`. Either one links the PR to the Linear ticket.
