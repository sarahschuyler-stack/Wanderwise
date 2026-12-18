# Wanderwise

Near-free travel deals from Florida. Goal: 500 gold stars, one per trip actually booked.

## How it works

- `index.html`, `style.css`, `app.js`: the static page (Flights, Cruises, All-Inclusives, Other).
- `deals.json`: written by the daily job. `stars.json`: one entry per booked trip.
- `profile.json`: your loyalty status, companion pass, traveler count. Edit by hand.
- `history.json`: the Iterations thread, one entry per run of the hunt (last 90).
- `sources.json`: feeds the job reads, plus the "check by hand" links.
- `scripts/update.mjs`: reads feeds, applies the rules, re-checks old deals, sends the top 5.

## Deal rules

- Flights: at least 20 miles per $1, all in, from Florida. 30 or more earns the Unicorn tier. 15 to 20 lands in a separate "Worth a look" list that never reaches the top 5; under 15 is rejected. Miles are straight-line there and back.
- Cruises: under $45 per person per day, fare + taxes + port fees + gratuities. A Margaritaville at Sea Heroes Sail Free cabin counts with a $0 fare: the taxes, port fees and gratuities still have to land under $45 a day.
- A price is "Verified" only when a person saw it on the booking page. Everything the robot finds is an "Unverified lead". No fare is ever invented or estimated.

## Purchase links

Every deal has a **Book it** button. For flights the robot reads the deal post and builds a Google Flights link for the exact route on the post's sample dates; pick the fare there and Google passes you to the airline's checkout. The card also links the airline's own site and the original post, and shows any promo code the post says you need. No site lets a robot link straight into a paid-for cart, so this is the shortest honest path. A hand-added deal must have an `https` `book_url` that goes to the booking page, or it is dropped.

## Update now

The button at the top of the page starts a fresh hunt, shows a progress bar with the time left (based on how long recent hunts took), then swaps in the new deals and timestamp. The hunt runs on GitHub, so each browser needs a key once:

1. GitHub > Settings > Developer settings > Fine-grained tokens > Generate new token.
2. Repository access: only this repo. Permissions: **Actions: Read and write**.
3. Paste it into "One-time setup" on the page. It stays in that browser.

Without a key the button reloads the latest hourly results. Button-started hunts skip the top 5 message.

## Getting to the airport

Each profile holds its own estimate of the car cost (gas, tolls, parking, round trip) for MCO/TPA and for MIA/FLL. It is split across the travelers and shown on every flight as a door-to-door figure. Deals from MIA or FLL show for a profile that has not ticked those airports only if they still reach 20 miles per $1 with that cost added. Defaults are placeholders ($90 and $160 per car); change them in the profile panel.

## Adding a deal you verified yourself

Add an object to `deals` in `deals.json` with `"manual": true`, a `book_url` for the booking page, `"status": "verified"` and a `verified_at` timestamp. Cruises need a `cruise` block (`fare_usd`, `taxes_fees_usd`, `gratuities_usd`, `nights`) and `per_day_usd`. For a Heroes Sail Free cabin set `fare_usd` to 0 and add `"heroes_fare": true`; the card then says it needs GOVX verification. Manual deals stay until their `expires.date` and are dropped if they break the rules.

## One-time setup

1. Settings > Pages > Source: **GitHub Actions**. (Pages on a private repo needs a paid GitHub plan; otherwise make the repo public.)
2. Optional secrets for the morning top 5 (Settings > Secrets and variables > Actions):
   - `SLACK_WEBHOOK_URL`, or
   - `RESEND_API_KEY` and `DIGEST_TO` (and `DIGEST_FROM` once you have a verified sender).
3. Create an issue label named `booked`.

The hunt runs every hour. The 6am Eastern run also sends the top 5. The Iterations thread gets a line each morning and whenever a deal appears or drops out. Run it any time from Actions > Daily deals > Run workflow.

## Gold stars

"We booked it!" opens a pre-filled issue. Submit it and the Gold star workflow adds the trip to `stars.json`. Only issues opened by the repo owner count.
