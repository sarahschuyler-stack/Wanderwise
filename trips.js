// Trip projects: start from a great flight (or from scratch), say what you still need to find,
// and the page keeps a running whole-trip total. Saved in this browser only, like profiles.
// Nothing here guesses a price: a line only counts once you type in what you actually found.
const TKEY = 'wanderwise.trips';
let trips = [];
try { trips = JSON.parse(localStorage.getItem(TKEY)) || []; } catch {}
if (!Array.isArray(trips)) trips = [];
const saveTrips = () => { try { localStorage.setItem(TKEY, JSON.stringify(trips)); } catch {} };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let openNext = null; // trip to open on the next full render

const KINDS = [
  { id: 'airfare', group: 'Transportation', name: 'Airfare', add: 'a flight', unit: 'pp', ask: 'e.g. nonstop, leaves Friday after work' },
  { id: 'transit', group: 'Transportation', name: 'Trains and buses', add: 'a train or bus', unit: 'pp', ask: 'e.g. airport train into town, rail pass, Brightline to Miami' },
  { id: 'car', group: 'Transportation', name: 'Rental car and driving', add: 'a car cost', unit: 'day', ask: 'e.g. compact with free cancellation, or gas and parking' },
  { id: 'lodging', group: 'Lodging', name: 'Lodging', add: 'a place to stay', unit: 'night', ask: 'e.g. walkable to the old town, kitchen, free cancellation' }
];
const UNITS = { total: 'in total', pp: 'per person', night: 'per night', ppnight: 'per person per night', day: 'per day' };
const hasNum = v => v !== '' && v != null && !isNaN(+v);
const people = t => Math.max(1, +t.travelers || 1);
const nightsOf = t => Math.max(0, Math.round(+t.nights || 0));
// How many times a price is paid. Rental days are counted one per night away.
const times = (t, unit) => ({ total: 1, pp: people(t), night: nightsOf(t), day: nightsOf(t), ppnight: people(t) * nightsOf(t) }[unit] ?? 1);
const timesWords = (t, unit) => {
  const n = people(t), k = nightsOf(t), s = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`;
  return { pp: s(n, 'traveler'), night: s(k, 'night'), day: s(k, 'day'), ppnight: `${s(n, 'traveler')} × ${s(k, 'night')}` }[unit] || '';
};

function tally(t) {
  const s = { found: 0, target: 0, looking: [], noTarget: 0, needNights: false, booked: 0, by: {} };
  for (const it of t.items) {
    const m = times(t, it.unit), b = (s.by[it.kind] ||= { found: 0, looking: 0, count: 0 });
    b.count++;
    if (m === 0 && (hasNum(it.price) || hasNum(it.target))) s.needNights = true;
    if (hasNum(it.price)) { s.found += it.price * m; b.found += it.price * m; if (it.booked) s.booked++; }
    else { s.looking.push(it); b.looking++; if (hasNum(it.target)) s.target += it.target * m; else s.noTarget++; }
  }
  return s;
}

function tripLine(t) {
  const s = tally(t), bits = [];
  if (t.items.length) bits.push(`${money(Math.round(s.found))} ${s.looking.length ? 'found so far' : 'in all'}`);
  if (s.looking.length) bits.push(`still looking for ${s.looking.length}`);
  else if (t.items.length) bits.push(s.booked === t.items.length ? 'all booked' : 'everything priced');
  return bits.join(' · ') || 'nothing added yet';
}

function sumHtml(t) {
  const s = tally(t), n = people(t), k = nightsOf(t);
  if (!t.items.length) return '<p class="muted">Add what you need below and the total builds itself.</p>';
  const rows = KINDS.map(kind => {
    const b = s.by[kind.id];
    if (!b) return '';
    return `<tr><td>${kind.name}</td><td>${b.looking ? `still looking for ${b.looking}` : ''}</td><td>${b.found || !b.looking ? money(Math.round(b.found)) : ''}</td></tr>`;
  }).join('');
  const miles = t.items.find(it => it.kind === 'airfare' && it.miles && hasNum(it.price));
  const out = [`<div class="trip-total"><b>${money(Math.round(s.found))}</b><span>${s.looking.length ? 'found so far' : 'for the whole trip'}${n > 1 ? `, all ${n} travelers` : ''}</span></div>`];
  if (s.found > 0) out.push(`<div>${money(Math.round(s.found / n))} per person${k ? `, ${money(Math.round(s.found / n / k))} per person per night away` : ''}.</div>`);
  out.push(`<table class="pay"><tbody>${rows}</tbody></table>`);
  if (s.looking.length) {
    const names = s.looking.map(it => esc(it.label || KINDS.find(x => x.id === it.kind).name)).join('; ');
    let hope = '';
    if (s.target > 0) hope = ` If ${s.noTarget ? 'the ones with a budget come' : s.looking.length > 1 ? 'they come' : 'it comes'} in where you hope: about <b>${money(Math.round(s.found + s.target))}</b> in all, ${money(Math.round((s.found + s.target) / n))} per person.`;
    if (s.noTarget) hope += ` ${s.noTarget} ${s.noTarget > 1 ? 'have' : 'has'} no budget yet, so ${s.noTarget > 1 ? 'they are' : 'it is'} not counted.`;
    out.push(`<div class="fit"><b>Still looking for:</b> ${names}.${hope}</div>`);
  } else out.push(`<div class="fit">${s.booked === t.items.length ? 'All booked. Go claim that gold star.' : 'Everything is priced. That is the whole trip.'}</div>`);
  if (miles && s.found > 0) out.push(`<div class="muted small">Whole trip${s.looking.length ? ' so far' : ''}: ${(miles.miles / (s.found / n)).toFixed(1)} miles per $1, per person, counting everything above.</div>`);
  if (s.needNights) out.push('<div class="unset small">Add dates or nights so the per-night and per-day prices can be totaled.</div>');
  return out.join('');
}

function footHtml(t, it) {
  const m = times(t, it.unit), w = timesWords(t, it.unit);
  let math;
  if (m === 0 && it.unit !== 'total') math = 'Add dates or nights above to total this.';
  else if (hasNum(it.price)) {
    const total = it.price * m, gap = hasNum(it.target) ? (it.target - it.price) * m : 0;
    math = `${w ? `${money(+it.price)} × ${w} = ` : ''}<b>${money(Math.round(total))}</b>${gap > 0 ? ` · ${money(Math.round(gap))} under what you hoped` : gap < 0 ? ` · ${money(Math.round(-gap))} over what you hoped` : ''}`;
  } else if (hasNum(it.target)) math = `Still looking. On budget that is ${w ? `${money(+it.target)} × ${w} = ` : ''}${money(Math.round(it.target * m))}.`;
  else math = 'Still looking. No price yet.';
  return `<span class="line-math">${math}${it.note ? ` <span class="muted">${esc(it.note)}</span>` : ''}</span>
    <span class="item-btns">
      ${/^https:\/\//.test(it.url || '') ? `<a href="${safeUrl(it.url)}" target="_blank" rel="noopener">Open link</a>` : ''}
      <label class="check"><input type="checkbox" data-f="booked"${it.booked ? ' checked' : ''}${hasNum(it.price) ? '' : ' disabled'}> Booked</label>
      <button type="button" class="link-btn" data-rm aria-label="Remove ${esc(it.label || 'this line')}">Remove</button>
    </span>`;
}

function itemHtml(t, it) {
  const kind = KINDS.find(x => x.id === it.kind);
  return `<div class="item${hasNum(it.price) ? ' found' : ''}" data-item="${it.id}">
    <label class="wide">What to look for <input data-f="label" type="text" maxlength="140" value="${esc(it.label)}" placeholder="${esc(kind.ask)}"></label>
    <label>Hoping for $ <input data-f="target" type="number" inputmode="decimal" min="0" step="any" value="${esc(it.target)}" placeholder="budget"></label>
    <label>Found it for $ <input data-f="price" type="number" inputmode="decimal" min="0" step="any" value="${esc(it.price)}" placeholder="not yet"></label>
    <label>Priced <select data-f="unit">${Object.entries(UNITS).map(([v, l]) => `<option value="${v}"${v === it.unit ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="wide">Link to it <input data-f="url" type="url" value="${esc(it.url)}" placeholder="paste the page where you found it"></label>
    <div class="item-foot wide">${footHtml(t, it)}</div>
  </div>`;
}

// One-tap searches, pre-filled with the trip's place, dates and party size. They open the search;
// the price still has to be read off the real page and typed in.
function linksHtml(t, kind) {
  const to = (t.destination || '').trim();
  if (!to) return '<span class="muted small">Add a destination for one-tap searches.</span>';
  const q = encodeURIComponent, from = (t.origin || '').trim(), n = people(t), dated = t.start && t.end;
  // Kayak's path misreads "City, ST" (Portland, OR came back as Orlando), so it gets City-ST.
  const span = dated ? ` ${t.start} to ${t.end}` : '';
  const list = {
    airfare: [['Google Flights', `https://www.google.com/travel/flights?q=${q(`flights${from ? ' from ' + from : ''} to ${to}${dated ? ` on ${t.start} through ${t.end}` : ''}${n > 1 ? ` for ${n} passengers` : ''}`)}`]],
    transit: [
      ['Transit directions', `https://www.google.com/maps/dir/?api=1&destination=${q(to)}&travelmode=transit`],
      ['Trains and buses there', `https://www.google.com/search?q=${q(`${to} airport train or bus to city center`)}`]
    ],
    car: [
      ['Kayak cars', `https://www.kayak.com/cars/${q(to.replace(/\s*,\s*/g, '-'))}${dated ? `/${t.start}/${t.end}` : ''}`],
      ['Search rental cars', `https://www.google.com/search?q=${q(`rental car ${to}${span}`)}`]
    ],
    lodging: [
      ['Google Hotels', `https://www.google.com/travel/search?q=${q(`hotels in ${to}${span}`)}`],
      ['Booking.com', `https://www.booking.com/searchresults.html?ss=${q(to)}${dated ? `&checkin=${t.start}&checkout=${t.end}` : ''}&group_adults=${n}`],
      ['Airbnb', `https://www.airbnb.com/s/${q(to)}/homes?adults=${n}${dated ? `&checkin=${t.start}&checkout=${t.end}` : ''}`]
    ]
  }[kind];
  return list.map(([name, url]) => `<a href="${safeUrl(url)}" target="_blank" rel="noopener">${name}</a>`).join('');
}

const kindHtml = (t, k) => `<div class="kind" data-kind="${k.id}">
    ${k.group === k.name ? '' : `<h4>${k.name}</h4>`}
    ${t.items.filter(it => it.kind === k.id).map(it => itemHtml(t, it)).join('')}
    <div class="kind-foot"><button type="button" class="btn ghost slim" data-add="${k.id}">+ Add ${k.add}</button><span class="sec-links" data-links="${k.id}">${linksHtml(t, k.id)}</span></div>
  </div>`;

function tripHtml(t, open) {
  const v = f => esc(t[f] ?? '');
  return `<details class="panel trip" data-trip="${t.id}"${open ? ' open' : ''}>
    <summary><span class="trip-name">${esc(t.name || 'Untitled trip')}</span> <span class="muted trip-line">${tripLine(t)}</span></summary>
    <div class="trip-form">
      <label class="wide">Trip name <input data-t="name" type="text" maxlength="60" value="${v('name')}" placeholder="e.g. Portland in the spring"></label>
      <label>Going to <input data-t="destination" type="text" maxlength="60" value="${v('destination')}" placeholder="city"></label>
      <label>Leaving from <input data-t="origin" type="text" maxlength="30" value="${v('origin')}" placeholder="MCO"></label>
      <label>Leave <input data-t="start" type="date" value="${v('start')}"></label>
      <label>Come home <input data-t="end" type="date" value="${v('end')}"></label>
      <label>Nights away <input data-t="nights" type="number" inputmode="numeric" min="0" max="365" value="${v('nights')}" placeholder="from dates"></label>
      <label>Travelers <input data-t="travelers" type="number" inputmode="numeric" min="1" max="12" value="${v('travelers')}"></label>
      <label class="wide">What matters on this one <textarea data-t="notes" rows="2" maxlength="600" placeholder="Must-haves, maybes, things to ask about…">${v('notes')}</textarea></label>
    </div>
    <div class="trip-sum">${sumHtml(t)}</div>
    <h3>Transportation</h3>
    ${KINDS.filter(k => k.group === 'Transportation').map(k => kindHtml(t, k)).join('')}
    <h3>Lodging</h3>
    ${kindHtml(t, KINDS.find(k => k.id === 'lodging'))}
    <div class="actions">
      <button type="button" class="btn ghost" data-copy>Copy summary</button>
      <button type="button" class="btn ghost danger" data-del-trip>Delete trip</button>
    </div>
  </details>`;
}

function renderTrips() {
  const box = document.getElementById('trip-list');
  const open = new Set([...box.querySelectorAll('.trip[open]')].map(el => el.dataset.trip));
  if (openNext) open.add(openNext);
  box.innerHTML = trips.length
    ? trips.map(t => tripHtml(t, open.has(t.id))).join('')
    : '<div class="empty">No trips saved yet. Tap "Plan this trip" on any deal, or start one from scratch.</div>';
  if (openNext) box.querySelector(`[data-trip="${openNext}"]`)?.scrollIntoView({ block: 'start' });
  openNext = null;
}

// Re-do the math in place, without rebuilding the inputs someone is typing in.
function patchTrip(el, t) {
  el.querySelector('.trip-name').textContent = t.name || 'Untitled trip';
  el.querySelector('.trip-line').textContent = tripLine(t);
  el.querySelector('.trip-sum').innerHTML = sumHtml(t);
  el.querySelectorAll('[data-links]').forEach(x => { x.innerHTML = linksHtml(t, x.dataset.links); });
  el.querySelectorAll('[data-item]').forEach(row => {
    const it = t.items.find(i => i.id === row.dataset.item);
    row.classList.toggle('found', hasNum(it.price));
    row.querySelector('.item-foot').innerHTML = footHtml(t, it);
  });
}

const newItem = (kind, extra = {}) => ({ id: uid(), kind, label: '', target: '', price: '', unit: KINDS.find(k => k.id === kind).unit, url: '', booked: false, ...extra });
const newTrip = (extra = {}) => ({ id: uid(), name: '', destination: '', origin: (me().airports || [])[0] || '', start: '', end: '', nights: '', travelers: +me().travelers || 1, notes: '', items: [], ...extra });

// A deal becomes the first line of a trip; what it does not cover becomes a "still looking" line.
function tripFromDeal(d) {
  const existing = trips.find(t => t.deal_id === d.id);
  if (existing) return existing;
  const p = party(d), lead = d.status === 'verified' ? '' : 'Unverified lead: confirm the price on the booking page.';
  const t = newTrip({ deal_id: d.id, name: d.title, destination: d.destination || '', origin: d.origin || '', travelers: p.n });
  if (d.tab === 'flights') {
    t.items.push(newItem('airfare', p.pass
      ? { label: `${d.airline}: ${d.title}`, price: String(p.total), unit: 'total', url: d.book_url, miles: d.miles_total, note: `Companion Pass covers one seat; add the companion's taxes. ${lead}` }
      : { label: `${d.airline}: ${d.title}`, price: String(d.price_usd), unit: 'pp', url: d.book_url, miles: d.miles_total, note: lead }));
    const car = me()[['MIA', 'FLL'].includes(d.origin) ? 'car_cost_south' : 'car_cost_home'];
    if (d.origin && hasNum(car)) t.items.push(newItem('car', { label: `Getting to ${d.origin}: gas, tolls, parking`, price: String(car), unit: 'total', note: 'Your estimate from the profile panel.' }));
    t.items.push(newItem('lodging', { label: `A place to stay in ${d.destination}` }));
  } else {
    t.items.push(newItem('lodging', { label: d.title, price: String(d.price_usd), unit: 'pp', url: d.book_url, note: lead }));
    if (d.tab === 'allinclusive') t.items.push(newItem('airfare', { label: `Flights to ${d.destination || 'the resort'}` }));
  }
  trips.unshift(t);
  return t;
}

function tripText(t) {
  const s = tally(t), n = people(t), lines = [t.name || 'Untitled trip'];
  lines.push([t.destination, t.start && t.end ? `${t.start} to ${t.end}` : '', nightsOf(t) ? `${nightsOf(t)} nights` : '', `${n} traveler${n > 1 ? 's' : ''}`].filter(Boolean).join(' · '));
  if (t.notes) lines.push(t.notes);
  for (const k of KINDS) {
    const items = t.items.filter(it => it.kind === k.id);
    if (!items.length) continue;
    lines.push('', k.name);
    for (const it of items) {
      const m = times(t, it.unit);
      const cost = hasNum(it.price) ? `${money(Math.round(it.price * m))}${it.booked ? ' (booked)' : ''}` : `still looking${hasNum(it.target) ? `, hoping for ${money(Math.round(it.target * m))}` : ''}`;
      lines.push(`- ${it.label || k.name}: ${cost}${it.url ? ` ${it.url}` : ''}`);
    }
  }
  lines.push('', `Found so far: ${money(Math.round(s.found))} (${money(Math.round(s.found / n))} per person)`);
  if (s.looking.length && s.target > 0) lines.push(`On budget for the rest: about ${money(Math.round(s.found + s.target))}`);
  return lines.join('\n');
}

const tripAt = el => { const box = el.closest('[data-trip]'); return box ? [box, trips.find(t => t.id === box.dataset.trip)] : []; };

document.addEventListener('input', e => {
  const [box, t] = tripAt(e.target);
  if (!t) return;
  const row = e.target.closest('[data-item]'), f = e.target.dataset.f, tf = e.target.dataset.t;
  if (row && f) {
    const it = t.items.find(i => i.id === row.dataset.item);
    it[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (!hasNum(it.price)) it.booked = false;
  } else if (tf) {
    t[tf] = e.target.value;
    if ((tf === 'start' || tf === 'end') && t.start && t.end) {
      const n = Math.round((new Date(t.end) - new Date(t.start)) / 864e5);
      if (n >= 0) { t.nights = String(n); box.querySelector('[data-t="nights"]').value = n; }
    }
  } else return;
  saveTrips();
  patchTrip(box, t);
});

document.addEventListener('click', e => {
  const plan = e.target.closest('[data-plan]');
  if (plan) {
    const t = tripFromDeal(visible()[+plan.closest('.card').dataset.i]);
    saveTrips(); openNext = t.id; state.tab = 'trips'; render();
    return;
  }
  if (e.target.closest('#trip-new')) {
    const t = newTrip(); trips.unshift(t); saveTrips(); openNext = t.id; render();
    document.querySelector(`[data-trip="${t.id}"] [data-t="name"]`)?.focus();
    return;
  }
  const [box, t] = tripAt(e.target);
  if (!t) return;
  const add = e.target.closest('[data-add]'), rm = e.target.closest('[data-rm]');
  if (add) {
    const it = newItem(add.dataset.add); t.items.push(it); saveTrips(); render();
    document.querySelector(`[data-item="${it.id}"] [data-f="label"]`)?.focus();
  } else if (rm) {
    const id = rm.closest('[data-item]').dataset.item, it = t.items.find(i => i.id === id);
    if ((it.label || hasNum(it.price)) && !confirm(`Remove "${it.label || 'this line'}"?`)) return;
    t.items = t.items.filter(i => i.id !== id); saveTrips(); render();
  } else if (e.target.closest('[data-del-trip]')) {
    if (!confirm(`Delete the trip "${t.name || 'Untitled trip'}"? This cannot be undone.`)) return;
    trips = trips.filter(x => x.id !== t.id); saveTrips(); render();
  } else if (e.target.closest('[data-copy]')) {
    const btn = e.target.closest('[data-copy]'), text = tripText(t);
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { btn.textContent = 'Copied'; }, () => { prompt('Copy the summary:', text); });
  }
});
