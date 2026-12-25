# Changelog

## 2.0.0 — Design-first fintech redesign
- Rebuilt the visual system around forest-dark and warm-light themes.
- Added persistent theme toggle without changing the finance workspace schema.
- Added custom dimensional inline SVG icon family for navigation, quick actions, transactions, goals and controls.
- Reworked mobile layout, sticky header, five-destination dock and native-feeling bottom-sheet transaction entry.
- Replaced generic quick actions with Transport, Food, Airtime & Data and Other shortcuts that preselect the expense category.
- Added a segmented available/savings/goals allocation meter.
- Preserved existing finance calculations, IndexedDB/localStorage persistence, backup format, pre-existing DOM IDs and data attributes.

## 1.0.0 — Fresh build
- Balance-first local-first finance tracker.
- Salary, overtime, allowance, realized payout and other-income entry.
- Expense entry with food subtypes and stock-up tagging.
- Savings buckets, goal funding, goal-funded purchases and non-duplicated cash accounting.
- Custom categories, reports, activity search/filtering, JSON backup/restore and CSV export.


## v3.0 — UI and entry refinement
- EL_FUEGO-only header wordmark and E account/settings menu.
- Removed Settings from primary navigation.
- Improved typography and plus-button optical centring.
- App-owned selection menus and confirmation/prompt sheets.
- Custom Other income source description.
- Multi-part daily Food entry with automatic combined total and separate category records.
- Service-worker cache refresh strategy updated.

## Refinement v4 — simplified money flow
- Header branding now reads **EL_FUEGO Wealth Tracker** on desktop and mobile.
- Income entry is intentionally simple: enter the amount received, date, and optional note. No account/source-of-funds selection is required.
- Expense entry no longer asks whether spending came from available funds or a funded goal. Record the expense; the tracker calculates the resulting balance.
- Savings and project contributions remain separate allocations/transfers, not expenses. Existing saved records remain compatible.
- Food still supports separate same-day amounts for eating outside, cooked-at-home food, and groceries/foodstuff.
- New goals/projects can be grouped as **Main project** or **Minor project**; the existing optional-project flag is reused for compatibility.
