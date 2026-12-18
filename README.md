# Wanderwise

Near-free travel deals from Florida. Goal: 500 gold stars, one per trip actually booked.

## How it works

- `index.html`, `style.css`, `app.js`: the static page (Flights, Cruises, All-Inclusives, Other).
- `trips.js`: the My trips tab, where a deal grows into a whole-trip plan.
- `deals.json`: written by the daily job. `stars.json`: one entry per booked trip.
- `profile.json`: your loyalty status, companion pass, traveler count. Edit by hand.
- `history.json`: the Iterations thread, one entry per run of the hunt (last 90).
- `sources.json`: feeds the job reads, plus the "check by hand" links.
- `scripts/update.mjs`: reads feeds, applies the rules, re-checks old deals, sends the top 5.

## Deal rules

- Flights: at least 20 miles per $1, all in, from Florida. 30 or more earns the Unicorn tier. 15 to 20 lands in a separate "Worth a look" list that never reaches the top 5; under 15 is rejected. Miles are straight-line there and back.
- Cruises: under $40 per person per day, fare + taxes + port fees + gratuities.
- A price is "Verified" only when a person saw it on the booking page. Everything the robot finds is an "Unverified lead". No fare is ever invented or estimated.

## Getting to the airport

Each profile holds its own estimate of the car cost (gas, tolls, parking, round trip) for MCO/TPA and for MIA/FLL. It is split across the travelers and shown on every flight as a door-to-door figure. Deals from MIA or FLL show for a profile that has not ticked those airports only if they still reach 20 miles per $1 with that cost added. Defaults are placeholders ($90 and $160 per car); change them in the profile panel.

## My trips

"Plan this trip" on any deal saves it as a trip project, or start one from scratch on the My trips tab. Each trip has Transportation (airfare, trains and buses, rental car and driving) and Lodging. A line says what to look for and what you hope to pay; once you find it, type in the real price and paste the link. The trip shows what is found so far, what is still missing, and what the total comes to if the rest lands on budget. Prices can be total, per person, per night, per person per night, or per day (days are counted one per night away). The search links are pre-filled with the place, dates and party size, but no price is ever fetched or guessed. Trips are saved in the browser, like profiles.

## Adding a deal you verified yourself

Add an object to `deals` in `deals.json` with `"manual": true`, `"status": "verified"` and a `verified_at` timestamp. Cruises need a `cruise` block (`fare_usd`, `taxes_fees_usd`, `gratuities_usd`, `nights`) and `per_day_usd`. Manual deals stay until their `expires.date` and are dropped if they break the rules.

## One-time setup

1. Settings > Pages > Source: **GitHub Actions**. (Pages on a private repo needs a paid GitHub plan; otherwise make the repo public.)
2. Optional secrets for the morning top 5 (Settings > Secrets and variables > Actions):
   - `SLACK_WEBHOOK_URL`, or
   - `RESEND_API_KEY` and `DIGEST_TO` (and `DIGEST_FROM` once you have a verified sender).
3. Create an issue label named `booked`.

The hunt runs every hour. The 6am Eastern run also sends the top 5. The Iterations thread gets a line each morning and whenever a deal appears or drops out. Run it any time from Actions > Daily deals > Run workflow.

## Gold stars

"We booked it!" opens a pre-filled issue. Submit it and the Gold star workflow adds the trip to `stars.json`. Only issues opened by the repo owner count.
