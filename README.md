# EL_FUEGO Wealth Tracker — Design-first v2.0

A mobile-first, local-first personal finance and capital-goals PWA designed around Nigerian day-to-day finances. The redesign adds a premium forest-dark flagship theme and a warm light theme while retaining the existing finance model and browser storage.

## Run / deploy

This is a static web application. Upload the **contents of this folder** to the root of a Cloudflare Pages project or another static host. It is not a Cloudflare Worker script by itself. For an existing `workers.dev` application, first check whether it is serving static assets or whether the Worker has a separate asset binding/build configuration.

Use HTTPS for service-worker and installable PWA support. Google Fonts (Manrope) are optional; system fallbacks are included.

## Design update

- Premium dark forest theme by default, with a persistent Light/Dark switch.
- Three-tier surface hierarchy, restrained borders, warm light surfaces and semantic income/expense/goal colours.
- Manrope typography with tabular numerals for financial values.
- Inline dimensional SVG icon family; no Unicode icon glyphs in the redesigned navigation and quick-log controls.
- Mobile-first shell with sticky blurred header, five destinations and a central quick-entry action.
- Native-feeling bottom sheet on mobile, centered sheet on wider screens, backdrop blur and reduced-motion support.
- Quick-log shortcuts for Transport, Food, Airtime & Data and Other. Food still supports separate Eat outside and Cooked at home entries.
- Overview allocation bar, activity timeline, goals, reports/insights, settings and zero-value states.

## Included workflows

- Available balance, monthly cash flow, recent activity and category spending breakdown.
- Income: salary, overtime (hours × configured hourly rate), allowances, realized prop-firm payouts and other income.
- Expenses: transport, food (Eat outside / Cooked at home), airtime & data, household & groceries, health, personal care, bills and miscellaneous. Household stock-ups can be marked separately.
- Savings buckets and goal funding are transfers, not expenses.
- Goal purchases reduce funded goal money first; only an unfunded remainder reduces available balance. The purchase is counted once in actual spending.
- Searchable activity, period-based reports, JSON backup/restore and CSV export.
- IndexedDB persistence with localStorage fallback; records remain on the current device/browser profile.

## Starting defaults

- Base salary: ₦275,000 per month (prefilled, not automatically booked as income).
- Weekday overtime rate: ₦1,200/hour.
- Initial goals: relocation ₦400,000; laptop ₦150,000; solar setup ₦450,000 (optional); household & personal ₦100,000.
- Currency can be changed in Settings.

Salary and prop-firm payout shortcuts are conveniences only: record income after it has actually been received.

## Data and backups

The existing `ELFuegoWealthDB` IndexedDB database and `elfuego_wealth_v1` localStorage fallback are retained. The theme preference is stored separately under `elfuego_wealth_theme`; it does not change the finance workspace schema. Export a JSON backup regularly, especially before clearing browser data or moving devices. Importing a backup replaces the current local workspace.

## Accounting behaviour

Available balance is opening balance plus income, less direct purchases and savings/goal funding, plus withdrawals, and less only the unfunded portion of a goal purchase. Goal/savings balances are tracked separately. Funding a goal is not spending. A purchase made with already-funded goal money is recorded as an expense without deducting that funded portion from available cash a second time.

## Compatibility note

The redesign preserves all pre-existing HTML IDs and `data-*` attributes used by the application. The finance calculations, transaction model, IndexedDB object store, storage key and backup structure remain unchanged. Visual hooks were added for the theme switch, allocation meter and category quick-log shortcuts.
