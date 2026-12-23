# Northwind ERP

Riiiiiiiight, so I built this app in 30 minutes. First - download [Vantage UI](https://www.vantage-ui.com/), then tell it:

> hi so i want to build a massive ERP system lots of features - comparable to leading ERP
> competition - do it please - use your own judgement. i want all the essentials in and then
> any custom components can be introduced later. take inspiration from SAP, but make it
> user-friendly.

After 10 minutes backend was ready, then I asked:

> ok, now i want you to build web admin - and make it familiar to SAP userss, but very friendly
> and clean at the same time. Don't use all the standard CRUD everywhere - try to approach each
> page differently on the web.

This repository is the result. Don't waste your tokens, use Vantage UI.

----

An ERP that SAP users will recognise, built to be easier to use. It covers sales, CRM,
purchasing, inventory, production, finance and HR for a made-up company, Northwind
Manufacturing, and comes loaded with a year of sample data.

**Live demo: https://erp.apps.vantage-ui.com**

> The demo has no sign-in, so anyone with the link can read the data and change it. Treat
> everything in it as sample data.

![Launchpad](docs/screenshots/web-launchpad.png)

## What's in it

| Area | What you can do |
|---|---|
| Sales | Customers and sales orders with line items, goods issue, billing and payments. The order page tracks each order from order to cash, and receivables are grouped by age |
| CRM | A pipeline of opportunities by stage, weighted by probability |
| Purchasing | Suppliers, purchase orders, goods receipt, supplier bills with an approval step, bill payments |
| Inventory | Products across three warehouses, a stock ledger, reorder levels and a one-click MRP run that drafts purchase orders and work orders |
| Production | Bills of materials and work orders on a shop-floor timeline. Completing an order consumes its components and books the finished goods |
| Finance | Chart of accounts, double-entry journal, general ledger, balance sheet and P&L. Shipments, invoices, bills and payments post to the ledger on their own |
| People | 34 departments in a hierarchy (shown as a tree table and an org chart), employees, leave requests |
| Cockpit | KPIs, items that need attention, revenue against costs, sales by category, top customers |

The business rules live in the database (`tests/schema.surql`): document numbers, status
flows, ledger postings, stock moves and guards against invalid changes. They hold no matter
which client does the writing. `tests/invariants.sh` checks 19 of them against the data.

## Web admin

Each area of the web admin uses its own kind of page instead of the same CRUD table
everywhere. There's a Fiori-style launchpad, a list report with infinite scroll and sorting
done on the server, object pages, a kanban board, an aging view, a stock card grid, a Gantt
timeline, financial statements and an org chart.

A browser session opens on a splash (`web/admin/src/Splash.tsx`): "Northwind ERP", a demo built
with VantageUI 1.12.3, the two messages quoted above, and how it was built, in measured numbers
kept in `web/admin/src/about.ts`. Refresh them with `scripts/session_stats.py <session log>`
and the file and test counts listed at the top of `about.ts`; never by hand. "About" in the
shell bar opens it again, at `/about`.

### Analytics

The web admin reports to the vantage-ui.com GA4 property (`G-R3BJYDRX24`, content group
`demo-erp`), from `web/admin/src/analytics.ts`. The tag loads only when the host is
`erp.apps.vantage-ui.com`. Everywhere else, localhost included, `track()` logs
`[ga] name params` to the console and sends nothing. Page views come from GA's enhanced
measurement, which follows the router's History API changes, so the app sends none itself.

| Event | Params | Fires when |
|---|---|---|
| `about_open` | `trigger`: `auto` or `link` | the splash opens on a first visit (`auto`), or from "About" in the shell bar or a load of `/about` (`link`) |
| `outbound_click` | `link_url` | "Build your own" on the splash, to vantage-ui.com |
| `demo_action` | `action`: `create_sales_order`, `confirm_order`, `move_opportunity` | a sales order is created, confirmed, or a pipeline card is dropped in a new stage, after the server accepts it |

To add one, call `track()` where the thing has succeeded:

```ts
import { track } from "../analytics";

if (await run(() => o.ship_order(), `${o.number} shipped`)) track("demo_action", { action: "ship_order" });
```

| | |
|---|---|
| ![Sales order](docs/screenshots/web-sales-order.png) | ![Sales orders](docs/screenshots/web-sales-orders.png) |
| ![Pipeline](docs/screenshots/web-pipeline.png) | ![Receivables](docs/screenshots/web-receivables.png) |
| ![Inventory](docs/screenshots/web-inventory.png) | ![Production](docs/screenshots/web-production.png) |
| ![Finance](docs/screenshots/web-finance.png) | ![People](docs/screenshots/web-people.png) |

## Desktop app

The desktop app is built from the same tables, from the YAML in `page/`, `menu/`, `form/`
and `action/`.

![Desktop cockpit](docs/screenshots/desktop-cockpit.png)

## How it fits together

![Vantage UI deploys vantage-server (on the demo cluster), which serves the React web admin and the WebSocket API; vantage-server uses SurrealDB, which holds the data and the business rules](docs/architecture.svg)

- **The app** is a Vantage project: tables, pages and actions in YAML, built in Vantage UI by
  its LLM agent. The desktop app runs from the same folder.
- **In production** it runs on `vantage-server`, the server Vantage UI runs locally, on
  the Vantage demo cluster. It serves the web admin and the WebSocket API it talks to.
- **SurrealDB** holds the data and the business rules (document numbers, ledger postings, stock
  moves, guards), so they hold for every client.

## Layout

| Path | What |
|---|---|
| `application.yaml` | App settings and profiles: `local` (desktop), `ci` (checks), `prod` (deployed) |
| `datasource/` | The SurrealDB connection. Its URL comes from `SECRET_SURREAL_URL` |
| `table/` | Tables, columns, references and rollups |
| `page/`, `menu/`, `form/`, `view/`, `layout/` | Desktop app |
| `action/` | Scripts behind the buttons, shared by the desktop app and the web admin |
| `api/admin.yaml` | The API the web admin uses: 28 entities over a WebSocket |
| `web/admin/` | The web admin (React, Vite, `@vantage-ui/client`) |
| `tests/` | Schema, seed generator, loader, invariants, DB copy tool, WebSocket probe |
| `scripts/session_stats.py` | Measures the agent's build session for the splash's numbers |
| `bench/`, `docs/benchmark.md` | Query benchmark: SurrealDB against other databases |
| `FEEDBACK.md` | Limits we hit in Vantage and SurrealDB, with measurements |

## Running it locally

1. Open the folder in Vantage. It starts SurrealDB from `composer.yaml`.
2. Load the schema and sample data with `tests/load.sh`, then check the rules with
   `tests/invariants.sh`.
3. Vantage serves `api/admin.yaml` locally. Start the web admin from the Services panel to
   open it in a browser.

## Deploying

Every push to `main` runs `.github/workflows/deploy.yaml`, which calls
[vantage-public/deploy](https://github.com/vantage-public/deploy). It builds the image from the
`Dockerfile` (the API and the built web admin on `vantage-server`) and proposes it as the next
version in [vantage-public/gitops](https://github.com/vantage-public/gitops). Merging that pull
request releases it.

Pull requests run `.github/workflows/checks.yaml`. It type-checks and tests the web app and
lints the workflows. It also starts a throwaway SurrealDB, loads the schema and data, checks
the business rules, runs the API on `vantage-server` with the `ci` profile, and presses the web
admin's buttons in a browser (`web/admin/e2e/`).

Production data is in the cluster's SurrealDB, in a namespace of its own. The cluster passes its
address and login to the app.
