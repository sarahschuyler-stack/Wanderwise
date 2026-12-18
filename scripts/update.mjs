#!/usr/bin/env node
// Daily job: read public feeds, apply the deal rules, re-check existing deals, write deals.json.
// It never invents or estimates a fare: every price is the one published in the source post,
// and stays an "Unverified lead" until a person confirms it on the booking page.
import { readFile, writeFile } from 'node:fs/promises';
import { FLORIDA, DESTINATIONS, milesBetween } from './places.mjs';

const ROOT = new URL('../', import.meta.url);
const UA = 'wanderwise-dealbot/1.0 (personal deal tracker; reads public RSS once a day)';
const LOOK_MILES_PER_DOLLAR = 15; // below this a flight is rejected
const MIN_MILES_PER_DOLLAR = 20; // the real bar: only these can make the top 5
const UNICORN_MILES_PER_DOLLAR = 30; // top tier: the "that can't be real" fares
const tierOf = mpd => (mpd >= UNICORN_MILES_PER_DOLLAR ? 'unicorn' : mpd >= MIN_MILES_PER_DOLLAR ? 'steal' : 'look');
const MAX_CRUISE_PER_DAY = 45; // per person per day: fare + taxes + port fees + gratuities
const LEAD_LIFETIME_DAYS = 3; // fares in deal posts usually vanish within days
const DROP_AFTER_DAYS = 7;

const readJson = async name => JSON.parse(await readFile(new URL(name, ROOT), 'utf8'));
const iso = d => new Date(d).toISOString();
const addDays = (d, n) => new Date(new Date(d).getTime() + n * 864e5);
const decode = s => s
  .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .trim();

async function get(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000), redirect: 'follow' });
  return { ok: res.ok, status: res.status, text: res.ok ? await res.text() : '' };
}

function parseRss(xml) {
  return [...xml.matchAll(/<item>(.*?)<\/item>/gs)].map(([, body]) => {
    const tag = t => decode((body.match(new RegExp(`<${t}[^>]*>(.*?)</${t}>`, 's')) || [])[1] || '');
    return { title: tag('title'), link: tag('link'), pubDate: tag('pubDate') };
  });
}

const findPlace = (table, text) => {
  const key = text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (table[key]) return key;
  return Object.keys(table).sort((a, b) => b.length - a.length).find(k => new RegExp(`(^|[^a-z])${k.replace(/\./g, '\\.')}([^a-z]|$)`).test(key));
};

// Titles look like: "Delta: Tampa – Porto, Portugal. $570 (Basic Economy) / $810 (Regular Economy). Roundtrip, including all Taxes"
function flightFromPost(post, source, log) {
  const m = post.title.match(/^(.+?):\s*(.+?)\s+[–—-]\s+(.+?)\.\s*\$([\d,]+)/);
  if (!m || !/roundtrip/i.test(post.title) || !/including all taxes/i.test(post.title)) return null;
  const [, airline, originText, destText, priceText] = m;
  const originKey = findPlace(FLORIDA, originText);
  const reverse = /vice versa/i.test(post.title) ? findPlace(FLORIDA, destText) : null;
  if (!originKey && !reverse) return null; // not a Florida departure
  const fl = FLORIDA[originKey || reverse];
  const farText = (originKey ? destText : originText).replace(/\(.*?\)/g, '').trim();
  const destKey = findPlace(DESTINATIONS, farText.split(',')[0]) || findPlace(DESTINATIONS, farText);
  if (!destKey) { log.skipped.push(`No coordinates for "${farText}" (${post.link})`); return null; }

  const price = Number(priceText.replace(/,/g, ''));
  const [lat, lon] = DESTINATIONS[destKey];
  const miles = Math.round(milesBetween(fl, { lat, lon }) * 2);
  const milesPerDollar = miles / price;
  if (milesPerDollar < LOOK_MILES_PER_DOLLAR) { log.rejected.push(`${post.title} -> ${milesPerDollar.toFixed(1)} mi/$`); return null; }

  const seen = post.pubDate ? new Date(post.pubDate) : new Date();
  return {
    id: `${source.id}:${post.link}`,
    tab: 'flights',
    title: `${fl.code} to ${farText}`,
    airline: airline.trim(),
    origin: fl.code,
    destination: farText,
    price_usd: price,
    price_basis: 'Round trip, per person, all taxes included, basic economy. Price as published by the source.',
    miles_total: miles,
    miles_per_dollar: Number(milesPerDollar.toFixed(1)),
    tier: tierOf(milesPerDollar),
    cents_per_mile: Number(((price / miles) * 100).toFixed(2)),
    miles_note: 'Straight-line distance there and back. Connections add miles, so the real figure is at least this good.',
    post_url: post.link,
    book_url: flightsUrl(fl.code, farText), // replaced with a dated link once the post has been read
    status: 'unverified_lead',
    verified_at: null,
    source: source.name,
    first_seen: iso(seen),
    last_checked: iso(new Date()),
    expires: { date: iso(addDays(seen, LEAD_LIFETIME_DAYS)).slice(0, 10), reason: 'Source gave no end date; fares like this usually last a few days.' },
    florida: fl.home
      ? { how: `Departs ${fl.code}. No positioning needed.`, total_trip_cost_usd: price }
      : { how: `Departs ${fl.code}. ${fl.getThere}.`, total_trip_cost_usd: null, cost_note: `$${price} fare plus getting to ${fl.code} (not priced).` }
  };
}

// Every deal carries a purchase link. For flights that is a Google Flights search for the exact route
// and the post's sample dates: pick the fare there and Google hands over to the airline's checkout.
// (No site lets a robot build a link straight into a paid-for cart, so this is the closest honest thing.)
const flightsUrl = (from, to, dates) =>
  `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${from} to ${to}${dates ? ` on ${dates.depart} through ${dates.return}` : ''}`)}`;

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
// "January 20th – 27th, 2027", "January 28th – February 4th, 2027", "December 28th, 2026 – January 4th, 2027"
export function parseDateRange(text) {
  const side = t => {
    const m = t.match(/([A-Za-z]+)?\s*(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?/);
    if (!m) return null;
    const month = m[1] ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
    return { month, day: +m[2], year: m[3] ? +m[3] : null };
  };
  const parts = text.split(/\s+[–—-]\s+/);
  if (parts.length !== 2) return null;
  const a = side(parts[0]), b = side(parts[1]);
  if (!a || !b || a.month < 0 || !b.year) return null;
  if (b.month < 0) b.month = a.month;
  if (!a.year) a.year = a.month > b.month ? b.year - 1 : b.year;
  const fmt = d => `${d.year}-${String(d.month + 1).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
  const out = { depart: fmt(a), return: fmt(b) };
  const real = s => { const d = new Date(s + 'T00:00:00Z'); return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s; };
  return real(out.depart) && real(out.return) && out.depart < out.return ? out : null;
}

// Pull the booking details out of a deal post: sample dates, airport codes, the airline's own site, any promo code.
export function bookingFromPost(html, deal) {
  const text = decode(html.replace(/&nbsp;|&#160;|\u00a0/g, ' '));
  const li = (text.match(/Sample Travel Dates?:\s*<\/h\d>\s*<ul>\s*<li>(.*?)<\/li>/s) || [])[1];
  const dates = li ? parseDateRange(li.replace(/<[^>]+>/g, '').replace(/&#8211;|&ndash;/g, '–')) : null;
  const flCodes = new Set(Object.values(FLORIDA).map(f => f.code));
  const codes = [...text.matchAll(/(?:Origin|Destination):\s*<\/strong>\s*([A-Z]{3})\b/g)].map(m => m[1]);
  const far = codes.find(c => !flCodes.has(c));
  const airline = (text.match(/How to Buy:\s*<\/h\d>.*?<a[^>]+href="(https?:\/\/[^"]+)"/s) || [])[1];
  const promo = (text.match(/(?:promo|discount)\s+code\s+([A-Z0-9]{4,12})\b/) || [])[1];
  return {
    via: 'Google Flights',
    to: far || deal.destination,
    dates,
    airline_url: airline && !/theflightdeal\.com|itasoftware/.test(airline) ? airline.replace(/^http:/, 'https:') : null,
    promo_code: promo || null
  };
}

async function addBooking(deal) {
  if (deal.tab !== 'flights' || deal.manual || !deal.post_url) return deal;
  try {
    const res = await get(deal.post_url);
    if (!res.ok) return deal; // keep the undated link and try again next run
    const booking = bookingFromPost(res.text, deal);
    return { ...deal, book_url: flightsUrl(deal.origin, booking.to, booking.dates), booking };
  } catch { return deal; }
}

// Hand-added deals (manual: true) must still pass the rules, and must carry a purchase link.
function passesRules(d) {
  if (!/^https:\/\//.test(d.book_url || '')) return false;
  if (d.tab === 'cruises') {
    const c = d.cruise;
    if (!c) return false;
    const total = c.fare_usd + c.taxes_fees_usd + c.gratuities_usd;
    return total / c.nights < MAX_CRUISE_PER_DAY;
  }
  if (d.tab === 'flights') return d.miles_total / d.price_usd >= LOOK_MILES_PER_DOLLAR;
  return true;
}

async function stillAlive(deal) {
  try { const r = await get(deal.post_url || deal.book_url); return r.status !== 404 && r.status !== 410; }
  catch { return true; } // a network hiccup is not proof the deal died
}

const score = d => (d.tier === 'look' ? -500 : 0) + (d.tab === 'flights' ? d.miles_per_dollar : d.tab === 'cruises' ? 1000 / (d.per_day_usd || MAX_CRUISE_PER_DAY) : 10) + (d.status === 'verified' ? 1000 : 0);

function digestLines(deals, siteUrl) {
  const top = deals.filter(d => d.tier !== 'look').sort((a, b) => score(b) - score(a)).slice(0, 5);
  if (!top.length) return ['No deals cleared the bar today. The bar stays where it is.', siteUrl];
  return [
    ...top.map((d, i) => {
      const metric = d.tab === 'flights' ? `${d.miles_per_dollar} mi/$` : d.tab === 'cruises' ? `$${d.per_day_usd}/day` : '';
      const tag = (d.tier === 'unicorn' ? 'UNICORN 30+ mi/$, ' : '') + (d.status === 'verified' ? 'Verified' : 'Unverified lead');
      return `${i + 1}. ${d.title}: $${d.price_usd} pp, ${metric} [${tag}] ${d.book_url}`;
    }),
    siteUrl
  ];
}

async function sendDigest(lines) {
  const text = `Wanderwise top deals, ${new Date().toISOString().slice(0, 10)}\n\n${lines.join('\n')}`;
  if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, '```\n' + text + '\n```\n', { flag: 'a' });
  const sent = [];
  if (process.env.SLACK_WEBHOOK_URL) {
    const r = await fetch(process.env.SLACK_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
    sent.push(`slack:${r.status}`);
  }
  if (process.env.RESEND_API_KEY && process.env.DIGEST_TO) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: process.env.DIGEST_FROM || 'Wanderwise <onboarding@resend.dev>', to: [process.env.DIGEST_TO], subject: 'Wanderwise: today\'s top deals', text })
    });
    sent.push(`email:${r.status}`);
  }
  console.log(sent.length ? `Digest sent (${sent.join(', ')})` : 'Digest not sent: no SLACK_WEBHOOK_URL or RESEND_API_KEY + DIGEST_TO set.');
  console.log(text);
}

async function main() {
  const sources = await readJson('sources.json');
  const profile = await readJson('profile.json');
  const previous = await readJson('deals.json').catch(() => ({ deals: [] }));
  const log = { skipped: [], rejected: [], sourceStatus: [] };
  const now = new Date();

  const found = new Map();
  for (const source of sources.automated) {
    try {
      const res = await get(source.url);
      if (!res.ok) { log.sourceStatus.push({ id: source.id, name: source.name, ok: false, note: `HTTP ${res.status}` }); continue; }
      const posts = parseRss(res.text);
      let kept = 0;
      for (const post of posts) {
        const deal = flightFromPost(post, source, log);
        if (deal) { found.set(deal.id, deal); kept++; }
      }
      log.sourceStatus.push({ id: source.id, name: source.name, ok: true, note: `${posts.length} posts read, ${kept} passed` });
    } catch (e) {
      log.sourceStatus.push({ id: source.id, name: source.name, ok: false, note: String(e.message || e) });
    }
  }

  const deals = [];
  for (const old of previous.deals || []) {
    const fresh = found.get(old.id);
    if (fresh) { // seen again today: keep first_seen and any human verification
      found.delete(old.id);
      const kept = old.booking ? { book_url: old.book_url, booking: old.booking } : {}; // post already read
      deals.push({ ...fresh, ...kept, first_seen: old.first_seen, status: old.status, verified_at: old.verified_at, expires: old.expires });
      continue;
    }
    if (!old.manual && old.tab === 'flights' && !old.post_url) { // from before deals carried a purchase link
      old.post_url = old.book_url;
      old.book_url = flightsUrl(old.origin, old.destination);
      delete old.search_url;
    }
    const expired = old.expires?.date && new Date(old.expires.date + 'T23:59:59Z') < now;
    const stale = !old.manual && addDays(old.first_seen, DROP_AFTER_DAYS) < now;
    if (expired || stale || !passesRules(old)) continue;
    if (!(await stillAlive(old))) continue;
    deals.push({ ...old, ...(old.tab === 'flights' ? { tier: tierOf(old.miles_total / old.price_usd) } : {}), last_checked: iso(now) });
  }
  for (const d of found.values()) if (new Date(d.expires.date + 'T23:59:59Z') >= now) deals.push(d);
  for (let i = 0; i < deals.length; i++) if (!deals[i].booking) deals[i] = await addBooking(deals[i]);
  deals.sort((a, b) => score(b) - score(a));

  const out = { updated_at: iso(now), rules: { worth_a_look_miles_per_dollar: LOOK_MILES_PER_DOLLAR, min_miles_per_dollar: MIN_MILES_PER_DOLLAR, unicorn_miles_per_dollar: UNICORN_MILES_PER_DOLLAR, max_cruise_per_person_per_day_usd: MAX_CRUISE_PER_DAY }, source_status: log.sourceStatus, deals };
  await writeFile(new URL('deals.json', ROOT), JSON.stringify(out, null, 2) + '\n');

  // Iterations thread: one entry per run, newest first, so the page can show what changed.
  const before = new Map((previous.deals || []).map(d => [d.id, d.title]));
  const after = new Map(deals.map(d => [d.id, d.title]));
  const history = await readJson('history.json').catch(() => []);
  const added = [...after].filter(([id]) => !before.has(id));
  const removed = [...before].filter(([id]) => !after.has(id));
  const sourceDown = log.sourceStatus.some(s => !s.ok);
  // Hourly runs only earn a line in the thread when something happened; the morning run always does.
  const worthLogging = added.length || removed.length || sourceDown || process.argv.includes('--morning') || !history.length;
  if (worthLogging) history.unshift({
    at: iso(now),
    total: deals.length,
    top_tier: deals.filter(d => d.tier !== 'look').length,
    added: [...after].filter(([id]) => !before.has(id)).map(([, t]) => t),
    removed: [...before].filter(([id]) => !after.has(id)).map(([, t]) => t),
    sources: log.sourceStatus.map(s => `${s.ok ? 'ok' : 'failed'}: ${s.name} (${s.note})`),
    rejected: log.rejected.length,
    no_coordinates: log.skipped.length
  });
  await writeFile(new URL('history.json', ROOT), JSON.stringify(history.slice(0, 90), null, 2) + '\n');

  console.log(`Wrote ${deals.length} deals.`);
  log.sourceStatus.forEach(s => console.log(`  ${s.ok ? 'ok  ' : 'FAIL'} ${s.name}: ${s.note}`));
  if (log.skipped.length) console.log(`Skipped (add city to scripts/places.mjs):\n  ${log.skipped.join('\n  ')}`);
  console.log(`Rejected, under 15 mi/$: ${log.rejected.length}`);

  const [owner, name] = profile.repo.split('/');
  if (!process.argv.includes('--no-digest')) await sendDigest(digestLines(deals, `https://${owner}.github.io/${name}/`));
}

if (process.argv[1] === new URL(import.meta.url).pathname) main().catch(e => { console.error(e); process.exit(1); });
