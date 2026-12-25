# EL_FUEGO Wealth Tracker — Refinement v9

A mobile-first, local-first personal finance and capital-goals PWA designed around Nigerian day-to-day finances. The redesign adds a premium forest-dark flagship theme and a warm light theme while retaining the existing finance model and browser storage.

## Run / deploy

This is a static web application. This package is deliberately flat: all HTML, CSS, JavaScript, manifest, service worker and icon files sit together in this one folder. Select all files inside this folder and upload them directly to the root of your GitHub repository or static-host project. There is no assets subfolder to upload separately. It is not a Cloudflare Worker script by itself. For an existing `workers.dev` application, first check whether it is serving static assets or whether the Worker has a separate asset binding/build configuration.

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
- Expenses: transport (work, market and other outings), food (Eat outside / Cooked at home / Bought food & groceries), airtime & data, household & groceries, personal care, bills and miscellaneous. Bulk/monthly stock-ups can be marked separately. Existing Health and Medication & pharmacy records are consolidated under Personal care.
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


## Refinement pass v3.0

- Header now displays the EL_FUEGO wordmark text only; no logo artwork and no extra Wealth/Tracker label. The top-right E opens the settings menu.
- Removed the separate Settings destination from the bottom dock and sidebar; settings remain accessible from the E menu.
- Improved Manrope typography hierarchy, font weights, tracking and tabular financial numerals.
- Corrected the central add button using an absolute-centred SVG glyph and balanced mobile dock spacing.
- Replaced browser prompt/confirm/alert dialogs with app-owned modal sheets.
- Replaced native select dropdowns with app-owned option menus while retaining the original select elements, names, IDs and change events for compatibility.
- Other income now supports a custom source description, stored as `sourceDetail` on the transaction without changing the existing workspace schema.
- Food entry supports separate amounts for Eat outside, Cooked at home and Bought food / groceries in one submission. Each positive amount is saved as a separate Food transaction on the same date, and the combined amount is checked against the available/funded balance. Existing single-subcategory food records remain compatible.
- Service worker cache version advanced and app-shell requests now prefer the network, falling back to cached files offline.

## Daily push reminder deployment note

Reliable notifications when the PWA is closed require a Cloudflare Worker endpoint, a scheduled Cron Trigger, Web Push VAPID keys and persistent push-subscription storage. This is not a separate paid API, but it is backend configuration and cannot be made reliable by front-end JavaScript alone. This refinement package does not silently enable scheduled push; it must be configured against the exact Cloudflare Workers/Pages deployment before activation.

### Simplified money flow (v4)
Record income as one amount received, then record everyday expenses as they happen. The app does not ask whether money came from a current account or savings, or which pool paid for an expense. Use **Move money** to allocate part of your available balance to a savings bucket or a named goal/project. Those allocations are transfers, not expenses; daily purchases remain expenses. The available balance is calculated from recorded income, expenses and allocations. Food can still be entered as multiple same-day amounts (eat outside, cooked at home, and bought food/groceries).
When creating a project, choose whether it is a main project or a minor project. This is only a grouping/priority label; both receive contributions through the same simple allocation flow.


## Refinement pass v5
Insights now supports this week, last week, this month, last month, year-to-date, all recorded time and a custom date range. The detailed expense report shows each category's total, share and transaction count. Expand a category to review individual purchases, dates, notes and amounts. The report can be exported as a CSV for spreadsheet analysis. Allocations to savings and projects remain transfers and are not included in expense totals.

The mobile navigation is a fixed five-column layout to keep the add button centred regardless of the active view. Settings are opened from a dedicated gear control. Transaction and confirmation dialogs are centrally aligned on mobile.


## Refinement v6 additions
- Monthly soft spending limits per expense category. Exceeding a limit shows a pulsing warning but never blocks a transaction.
- Goal projects can be renamed, repriced, reclassified, and deleted when no funds remain. Funded projects must be withdrawn/reallocated before deletion to protect balances.
- Full JSON backup reminder appears when the app is opened and a backup is due; dismissed reminders snooze for seven days. The reminder cannot run while the app is closed. Exported backups should be copied off-device (cloud drive/email/another device).
- Savings buckets are manual allocations; weekly/monthly labels do not trigger automatic transfers.
- New settings are included in JSON backups and preserve compatibility with existing workspace data.


## Refinement v7
- Insights now has in-app Overview, Expenses, Income, and Savings reports sharing the same week/month/year/custom date filter.
- Income entries have explicit types including Salary, Overtime, Allowance, Professional fee, Tips / gifts, Prop-firm payout, and Other income, plus an optional description.
- Income and savings reports can be viewed before optionally exporting CSV.
- Savings reporting shows allocations, withdrawals, goal-funded purchases, and current held balances.


## Refinement v8 notes

- Insights has consistent responsive metric cards and detailed expandable expense categories. Each category includes a cumulative item/purpose roll-up and individual transaction history for the selected period.
- Household purchase descriptions (for example fuel, detergent or tyres) are included in expense analytics. For best item-level reporting, enter a clear description for each purchase record.
- Transport can be classified as work commute, market transport, other outings or other transport.
- Food entry remains cumulative: enter one or more of Eat outside, Cooked at home and Bought food/groceries in the same form; the app records each amount separately for reporting.
- Bulk/monthly stock-up is a flag on an expense, not a separate category. Use it for salary-day foodstuff, groceries and household supplies.
- Funds can be withdrawn from both savings buckets and capital goals. The withdrawal is a transfer back to available balance, not an expense.
- Separate Health and Medication & pharmacy categories are removed; their existing transactions and spending limits are merged into Personal care during state normalisation.

## Refinement v9 additions

- Expense descriptions are remembered by category and suggested as you type, including partial word matches (for example `BA` → `Barbing`, `Grass` → `Cut grass`) and small spelling differences. Historical transaction text is not rewritten.
- Savings goals are grouped into Major Projects and Minor Projects. Each goal can store a manual/daily/weekly/monthly contribution preference. This preference does not schedule or debit money automatically.
- Editing a goal target does not move funds or rewrite prior contributions.
- Full JSON backup includes transactions, savings buckets, goals, target/cadence preferences, reusable descriptions, categories, limits, profile and settings. On Android, Share to Drive uses the system share sheet when supported; otherwise download the JSON and upload it to Drive. To restore on another phone, download the JSON from Drive and use Import JSON.
- The PWA manifest now declares 192×192 and 512×512 PNG icons for installability. The service-worker cache version is v9.
