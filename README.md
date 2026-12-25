# Finance Tools

A collection of client-side portfolio and retirement planning tools. Model how long your money lasts, project growth with contributions, estimate sustainable income, and explore historical market returns.

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS v4 · Recharts

---

## Tools

### Planners

| Tool | Description |
|------|-------------|
| **Portfolio Longevity** | Enter portfolio value, expected annual return, and monthly withdrawal. See how many years the portfolio will last, with a depletion chart. |
| **Compound Growth** | Project investment growth with regular contributions (weekly / monthly / quarterly / annually). |
| **Retirement Drawdown** | Solve for the monthly withdrawal that depletes the portfolio at a chosen life expectancy. |
| **Yield Calculator** | Estimate monthly and annual income at 4–8% yields. Dual currency (USD & GHS). |
| **Dynamic Withdrawal** | Backtest fixed withdrawal rates against real S&P 500 returns (1926–present). |
| **Safe Withdrawal Rate** | Historical capital-preservation success rates of dynamic annual withdrawals across every eligible starting year (ending value ≥ starting value). |
| **Required Capital** | Calculate the starting amount needed to support a fixed monthly withdrawal forever or for a set number of years. |

### Markets

| Tool | Description |
|------|-------------|
| **S&P 500 Returns** | Rolling CAGRs, annual returns, and best / latest / worst windows. |
| **Crypto Returns** | Bitcoin annual returns — rolling windows and extreme periods. |
| **GSE Returns** | Ghana Stock Exchange Composite Index in cedis since 2011, with completed-year rolling CAGR and annual history. |
| **USD/GHS Returns** | Exchange-rate annual returns — rolling windows and extremes. |
| **S&P 500 + USD/GHS Returns** | S&P 500 total returns in GHS using matching annual stock and exchange-rate data. |

---

## Getting started

```bash
# Install dependencies (npm or bun)
npm install
# or
bun install

# Start dev server
npm run dev
# or
bun dev
```

App runs at [http://localhost:5000](http://localhost:5000).

```bash
# Production build
npm run build

# Preview production build
npm run preview
```

---

## Project structure

```
src/
├── App.tsx                 # Shell, navigation, page routing
├── PortfolioLongevity.tsx  # How long will the portfolio last?
├── CompoundGrowth.tsx
├── RetirementDrawdown.tsx
├── PortfolioYield.tsx
├── DynamicWithdrawal.tsx
├── SafeWithdrawalRate.tsx
├── RequiredCapital.tsx
├── SP500Returns.tsx
├── CryptoReturns.tsx
├── UsdGhsReturns.tsx
├── SP500GhsReturns.tsx
├── data/
│   ├── historicalReturns.ts  # S&P 500 annual total returns
│   ├── gseReturns.ts
│   ├── bitcoinReturns.ts
│   ├── usdghsReturns.ts
│   └── sp500GhsReturns.ts
├── components/ui/            # shadcn-style Radix primitives
└── styles.css
```

All calculations run in the browser. Guest users save settings locally without signing in. With Firebase configured, public market data is available to guests and signed-in users; optional Google sign-in enables account-scoped calculator setting sync. Without Firebase, the tools run locally using bundled market data. See `FIREBASE_SETUP.md` for account and offline behavior.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Production build |
| `npm run preview` | Preview production build |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |

---

## Notes

- Dark, light and system themes are available in the profile menu (including guest mode).
- Each monetary input uses only the selected primary currency. Both USD and GHS appear in results, tables and monetary chart labels/tooltips, with the preferred currency shown first. The shared USD/GHS exchange-rate assumption converts the displayed values; existing calculator balances and calculations remain internally in USD. The initial rate of 15 is an editable example, not a live quote. It replaces previous per-tool exchange-rate assumptions.
- Full-history annual returns display as heatmaps, with the latest 10 available years initially shown. View All History reveals all available years.
- Firebase is optional for local use. Google sign-in and cloud persistence require Firebase configuration.
- Historical market data uses Firestore when initialized; bundled data is available as a labelled fallback.
