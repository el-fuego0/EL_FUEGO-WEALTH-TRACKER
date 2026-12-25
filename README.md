# EL_FUEGO Wealth Tracker

A fresh, local-first personal finance tracker designed around Nigerian day-to-day finances. It is a static web app/PWA: no account, bank connection, paid API or backend is required.

## Run / deploy

Upload the contents of this folder to a static host such as Cloudflare Pages, or serve the folder locally with any static web server. HTTPS is required for installable PWA/offline service-worker support. Google Fonts are optional; the app uses system fallbacks when offline.

## Included workflows

- Available balance, monthly cash flow, recent transactions and spending category breakdown.
- Income: salary, overtime (hours × configured hourly rate), allowances, realized prop-firm payouts and other income.
- Expenses: transport, food (Eat outside / Cooked at home), airtime & data, household & groceries, health, personal care, bills and miscellaneous. Household stock-ups can be marked separately.
- Savings buckets and goal funding are recorded as transfers, not expenses.
- Goal purchases reduce the funded goal first. Only any unfunded remainder is deducted from available balance; the full purchase is still counted once in actual spending.
- Reports exclude transfers from expenses and include actual purchases.
- JSON backup/restore and CSV transaction export.
- IndexedDB local storage with a localStorage fallback; no records are sent to a server.

## Starting defaults

- Base salary: ₦275,000 per month (prefilled, not automatically booked as income).
- Weekday overtime rate: ₦1,200/hour.
- Initial goals: relocation ₦400,000; laptop ₦150,000; solar setup ₦450,000 (optional); household & personal ₦100,000.
- Currency can be changed in Settings.

The salary shortcut is a convenience only: confirm the amount and save income after it has actually been received. Prop-firm payouts must likewise be recorded only after receipt.

## Data and backups

Data is held in the browser's local IndexedDB on the current device/browser profile. Export a JSON backup regularly, especially before clearing browser data or moving to another phone. Importing a backup replaces the current local workspace. CSV contains transaction rows for spreadsheet use.

## Important accounting behaviour

Available balance is opening balance plus income, less direct purchases, savings transfers and goal funding, plus savings withdrawals and less any part of a goal purchase not covered by already-funded goal money. Savings and goal balances are held separately. Funding a goal does not count as spending. A purchase against goal funds reduces the goal balance and records the purchase as an expense, without deducting that funded portion from available cash again.
