# Blackjack Edge

**Learn to beat the house.** A blackjack strategy trainer that lets you play real shoes, drill any hand on demand, and see why each play is right.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

[![Blackjack Edge: learn to beat the house](https://blackjackedge.vercel.app/opengraph-image)](https://blackjackedge.vercel.app)

Most trainers make you wait for the hand you want to practise. Blackjack Edge lets you pick any spot, such as soft 18 against a 9, and get the answer, the expected value of every option, and a plain-English reason straight away. You can then play it out or simulate it thousands of times.

## Features

### Play at the table

- **Real shoes.** Choose 1 to 8 decks and how deep the dealer goes before shuffling. Bankroll and bet sizing work like a real table.
- **Casino rule presets** (Vegas Shoe, Strip Classic, Single Deck Pitch, Double Deck, European No-Hole, Atlantic City, 6:5 Trap), or set each rule yourself:
  - whether the dealer hits soft 17 and peeks for blackjack;
  - double and split rules;
  - surrender;
  - the blackjack payout;
  - whether insurance is offered.
- **Four coaching modes:**
  - **Silent:** real-play pressure; mistakes are reviewed after the hand.
  - **Hint:** press `?` for help only when you want it.
  - **Live:** stops a wrong play before it happens so you can change your mind.
  - **Guided:** highlights the correct move at every decision.
- **Targeted drills.** Practise one group of hands until it sticks: soft hands, pair splitting, stiff hands against strong or weak dealer cards, doubling spots, or surrender decisions. You can also drill your own costliest mistake in one click.

### Look up and practise any hand

- **Scenario Lab.** Pick any player hand against any dealer up card to see:
  - the correct play and why;
  - the expected value of hit, stand, double, split and surrender;
  - a simulation over thousands of rounds.

  Then play that exact hand at the table.
- **Strategy chart.** The full basic-strategy chart for your current rules. Click any cell to open it in the Lab.

### Track your progress

- **Session stats:**
  - accuracy by hand type;
  - the mistakes costing you the most expected value;
  - a check on whether your play slips after losses;
  - a bankroll graph.
- **Card-counting overlay (optional).** Shows the Hi-Lo running and true count, what's left in the shoe, and the plays that change with the count.

### Look and sound

- **Themes:** Studio (light, dark or system), Classic felt and Orbit. Pick the table colour, card back and accent colour.
- **Sound:** recorded card and chip sounds, plus short chimes for wins, losses and pushes that match the theme. Press `M` to mute.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `H` `S` `D` `P` `R` | Hit, stand, double, split, surrender |
| `Space`, `Enter` or `N` | Deal the next hand |
| `[` / `]` | Halve or double your bet |
| `I` or `Y` / `N` | Take or decline insurance |
| `?` | Show or hide the hint |
| `Esc` / `Enter` | When the Live coach stops a play: change it, or go ahead anyway |
| `M` | Mute or unmute sound |

## Tech stack

- **[Next.js 16](https://nextjs.org)** (App Router), **React 19**, **TypeScript**
- **Tailwind CSS 4**: every theme is built from one shared set of colour roles
- **Web Audio API**: sounds are timed to the card animations
- **[Better Auth](https://better-auth.com)** and **Postgres**: optional sign-in that syncs stats across devices
- **[Vitest](https://vitest.dev)**: tests for the game engine, strategy, expected values and sound timing
- Hosted on **[Vercel](https://vercel.com)**

## Getting started

You need Node.js 20.9 or later and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev         # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm test` | Run the test suite |
| `pnpm lint` | Lint with ESLint |
| `pnpm build` | Create a production build |

## Project structure

| Path | Contents |
| --- | --- |
| `src/engine/` | Rules, seeded shoe and the game logic (no UI code) |
| `src/strategy/` | Basic-strategy advisor with explanations, expected-value calculator, simulator and count-based plays |
| `src/session/` | Table state, coaching, grading, drills, stats and deal timing |
| `src/sound/` | Which sound plays when, and the audio engine |
| `src/theme/` | Theme and appearance settings |
| `src/components/` | User interface |
| `src/app/` | Pages, API routes, icons and link-preview image |

## Sign-in and cloud stats (optional)

By default everyone plays as a guest, and stats are saved in the browser. To let players sign in and sync stats across devices:

1. Add a Postgres database, for example `vercel integration add neon`. This sets `DATABASE_URL`.
2. Set `BETTER_AUTH_SECRET` (generate one with `openssl rand -base64 32`) and `BETTER_AUTH_URL` (your site's address).
3. Create an OAuth app for each provider you want: Google, GitHub, Discord or Apple.
   - Set its redirect URI to `<BETTER_AUTH_URL>/api/auth/callback/<provider>`.
   - Set the matching `*_CLIENT_ID` and `*_CLIENT_SECRET`.
4. Create the sign-in tables: `pnpm dlx auth@latest migrate`.
5. Redeploy. The **Sign in** button appears, with one button for each provider you set up.

`.env.example` lists every variable.

## Credits

Card and chip sounds are from [Casino Audio](https://kenney.nl/assets/casino-audio) by Kenney, released under CC0 and trimmed and normalised for the web. Outcome chimes are generated in the browser.

## License

Released under the [MIT License](LICENSE).
