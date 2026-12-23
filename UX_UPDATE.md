# UX improvement update

## What's changed
- Real loading skeletons for initial Firebase account hydration and first-time loading of code-split planner and market pages. Already-available tools render immediately; there are no artificial delays.
- Reduced-motion-aware shimmer, progress indicators, account menu entrances, button states, and result transitions.
- Toasts for calculated results, confirmed saves/deletes, refresh, import, sync and sign-in/sign-out. The historical data screen also retains an inline status message.
- Account settings synchronization status distinguishes pending, syncing, synced and unconfirmed settings.
- Error recovery for failed tool rendering or chunk loading, clearer authentication/network/permission/storage messages, blocked duplicate operations, and timeout warnings that don't imply an underlying request was cancelled.
- Historical refreshes retain the last loaded records while work is in progress.
- Recharts v3 rolling-return point selection uses the active axis label; a pre-existing Required Capital type mismatch was corrected. No financial formulas, stored records, Firebase configuration, database paths, or security rules were changed.

## Apply the update
This ZIP is the full updated source project; it does not contain dependencies, production build output or a private environment file. Keep your existing `.env.local` and deployment environment variables. Extract into your project (or use a fresh project directory), then run:

```sh
npm ci
npx tsc --noEmit
npm run dev
npm run build
```

No additional runtime dependencies or Firebase deployment/rules changes are required.

## Verification
- Dependency installation, strict TypeScript check, and Vite production build passed.
- All 12 pages rendered in local mode with reduced motion enabled. Browser smoke checks: route skeleton, calculator feedback, historical save/reload/delete (prior to removal of Personal Portfolio), browser-storage failure, failed lazy tool load with navigation recovery, and mobile width.
- The build still reports an existing large main-chunk warning, although several independent tools are now split into separate chunks.
- Live Google sign-in and Firestore operations require your configured Firebase project; they were not tested against a real account.

## Firebase integration checklist
1. Open the app as a guest, then optionally sign in and confirm the loading skeleton is shown until account data is ready.
2. Edit a calculator and open the account menu to inspect pending/syncing/synced settings.
3. Use Sync now; confirm success follows completion. Disconnect, edit settings, reconnect, then verify synchronization.
4. As an admin, initialize/refresh/edit market data and verify the inline feedback and toast. As a regular user, verify shared datasets remain read-only.
5. Simulate a network timeout or denied permission. Confirm that a failed historical write does not display a success message and a timed-out write asks you to refresh before retrying.
