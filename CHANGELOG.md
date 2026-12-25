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


## Refinement v5 — navigation, dialogs and expense analytics
- Replaced the E settings control with a dimensional settings gear icon while preserving its settings menu.
- Rebuilt the mobile navigation as a fixed five-column grid; the central add action now occupies a mathematically fixed centre column and cannot shift with active labels or page content.
- Centralised transaction-entry and confirmation dialogs on mobile instead of sliding them up from the bottom.
- Tightened allocation destination/select field geometry to keep each label and control inside its own aligned field.
- Expanded Insights date filters to this week, last week, this month, last month, this year, all time and a custom from/to range.
- Added cumulative expense analytics by category, percentage and record count, plus expandable purchase-level details and CSV export for the selected period.
- Improved Food purchase descriptions in activity and detailed expense reports.
- Advanced the service-worker cache version to v5.


## v6 — Backup, spending limits and goal management
- Added due monthly backup prompt and backup timestamp; reminder runs on app launch, with a seven-day snooze.
- Added editable monthly soft limits for every standard/custom expense category with a pulsing over-limit status. Spending is never blocked.
- Added edit/delete actions for goals; deletion is guarded while funds remain.
- Clarified that weekly/monthly savings buckets are manually funded, not automated schedules.


## v7 — In-app financial reporting
- Added report navigation for Overview, Expenses, Income, and Savings.
- Added income source classification for salary, tips/gifts, professional fees and other receipts.
- Added detailed income and savings reports with optional CSV export.


## v8 — final UX and financial detail pass
- Reworked Insights metric cards and income/savings panels with consistent padding, fixed text rows, tabular amounts and responsive alignment.
- Standardised icon wrapper geometry and centred SVG artwork across navigation, actions, cards and controls.
- Kept transaction dialogs centrally aligned on mobile rather than presenting them as bottom sheets.
- Added transport purposes: transport to work, transport to market, other outings and other transport.
- Kept the existing cumulative Food entry workflow unchanged: enter Eat outside, Cooked at home and/or Bought food/groceries amounts together; each type remains separately reportable.
- Removed separate Health and Medication & pharmacy categories; existing records and limits are consolidated under Personal care without deleting transaction history.
- Added purchase roll-ups inside each expandable expense category, showing cumulative item/purpose totals and individual dated transactions. Household descriptions such as fuel, detergent and tyres now appear in these analytics.
- Clarified bulk/monthly stock-up marking for non-daily purchases.
- Added withdrawals from funded capital goals as well as savings buckets. Withdrawals return money to available balance, reduce the destination balance, and appear in savings reports; deleting a withdrawal reverses the balance change.
- Advanced service-worker cache to v8.

## Refinement v9 — Smart descriptions, flexible projects & install icon

- Added a category-specific reusable expense-description library. Suggestions use prefix, whole-word, substring and small typo-tolerance matching; one-character input can surface one strong category match, while longer queries show up to three ranked matches.
- Historical expense descriptions seed the suggestion library without rewriting old transaction records. New descriptions are stored once per category and reused; suggestions appear in a compact inline popover.
- Major and minor savings projects now render in separate groups. Projects retain editable target amounts and gain a contribution-cadence preference (manual, daily, weekly or monthly); cadence is informational and never triggers automatic debits.
- Target edits change only the target and progress calculation. Existing funded amounts, contribution transactions and account balances remain untouched.
- Full JSON backups now explicitly carry the complete workspace, including the reusable description library and project preferences, with a backup format/schema marker. Added an Android share-sheet action to send the JSON backup to Google Drive when available; download/import remains the fallback and restore route.
- Added clean white-W-on-emerald PNG app icons at 192px and 512px, updated the PWA manifest and Apple touch icon, and bumped the service-worker cache to v9.
- Existing IndexedDB database name, object store, key, transaction IDs and financial calculations are preserved.


## Packaging refinement — flat Android upload
- Moved `icon.svg`, `icon-192.png` and `icon-512.png` into the project root so every app file can be selected together on Android.
- Updated HTML icon links, manifest icon paths and service-worker precache paths to use root-level icons.
- Advanced the service-worker cache name to v10 so deployed clients fetch the corrected app shell.
