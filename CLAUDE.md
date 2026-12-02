# Working in this repo

- Read `docs/PROJECT.md` first. At the end of every session, update its **Status**, **Decisions** and **Open items**.
- Styles come only from `design/tokens.json` (run `npm run design:build`). Follow `docs/DESIGN.md` for every screen.
- A new disease is a new file in `diseases/`; never hard-code a disease in engine code.
- Engine changes need tests (`npm test`); schema changes need `npm run test:schema` to pass, including the RLS checks.
- Patient data: never add fields for names, addresses, exact birth dates or other direct identifiers.
- Izzy approves designs and any data-model change before it's built. Mock up first, then build.
