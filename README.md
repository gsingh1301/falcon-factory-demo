# falcon-factory-demo

A small dummy "trips" service. It exists only to demo the Falcon software factory: tickets in Linear are picked up by an orchestrator, coded by agents in sandboxes, and arrive here as pull requests.

No real Falcon code or data lives here.

## Run

```bash
npm install
npm start      # http://localhost:3000/health
npm test
```

## Rules

- `main` is protected: every change comes through a pull request.
- Branches are named after the Linear ticket, e.g. `log-1-trips-endpoint`, so Linear links the PR.
