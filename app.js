const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^https:\/\//.test(u || '') ? esc(u) : '#');
const money = n => (n == null ? 'n/a' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const when = t => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }) + ' ET';
const load = f => fetch(`${f}?t=${Date.now()}`, { cache: 'no-store' }).then(r => r.json());
const EMPTY = {
  flights: 'No flight cleared 20 miles per dollar today. The bar is high on purpose.',
  cruises: 'No cruise under $45 a day, all in, has been confirmed yet. Try the manual links below.',
  allinclusive: 'No all-inclusive steals confirmed yet. Try the manual links below.',
  other: 'No status matches, transfer bonuses or oddities logged yet.'
};
let state = { tab: 'flights', deals: [], profile: {}, sources: {} };

// Traveler profiles live in this browser only. Storage can be blocked, so every access is guarded.
const KEY = 'wanderwise.profiles';
const ALL_AIRPORTS = ['MCO', 'TPA', 'SFB', 'PIE', 'MIA', 'FLL'];
let book = { active: 0, list: [] };
const me = () => book.list[book.active] || book.list[0];
const blank = name => ({ name, travelers: 2, chase_points: '', chase_cpp: '1.25', southwest_points: '', hyatt_points: '', companion_active: '', companion_expires: '', hero: '', cruise_status: '', car_cost_home: '90', car_cost_south: '160', airports: ['MCO', 'TPA'] });
function loadBook(profile) {
  try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved && saved.list && saved.list.length) book = saved; } catch {}
  if (!book.list.length) {
    const first = blank('Me');
    first.travelers = profile.travelers || 2;
    first.hero = profile.govx_hero ? 'yes' : '';
    first.chase_cpp = String(profile.chase_portal_cents_per_point || 1.25);
    first.airports = profile.home_airports || first.airports;
    book = { active: 0, list: [first] };
  }
  if (!book.list[book.active]) book.active = 0;
  book.list.forEach(p => { // profiles saved before car costs existed
    if (p.car_cost_home !== undefined) return;
    p.car_cost_home = '90'; p.car_cost_south = '160'; delete p.south_fl_cost;
    if (p.name === 'Me' && +p.travelers === 1) p.travelers = 2;
  });
  book.list.forEach((p, i) => { if (p.hero === undefined) p.hero = i === 0 && profile.govx_hero ? 'yes' : ''; }); // profiles saved before the Heroes field
}
const saveBook = () => { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch {} };
const passLive = p => p.companion_active === 'yes' && (!p.companion_expires || new Date(p.companion_expires + 'T23:59:59') >= new Date());

// What this deal costs the active profile's whole party.
function party(d) {
  const p = me(), n = Math.max(1, +p.travelers || 1);
  const pass = d.tab === 'flights' && /southwest/i.test(d.airline || '') && passLive(p) && n >= 2;
  const paying = pass ? n - 1 : n;
  return { n, pass, paying, total: d.price_usd * paying };
}
// Whole-trip cash for the party: fares plus the car cost of reaching the airport.
function doorToDoor(d) {
  const v = d.tab === 'flights' && d.origin ? me()[['MIA', 'FLL'].includes(d.origin) ? 'car_cost_south' : 'car_cost_home'] : '';
  return v === '' || v == null ? null : party(d).total + +v;
}

function fitLine(d) {
  const p = me(), t = party(d), cpp = +p.chase_cpp, have = +p.chase_points || 0;
  const parts = [];
  if (d.heroes_fare) parts.push(p.hero === 'yes'
    ? `<b>Heroes fare:</b> ${esc(p.name)} is marked as a GOVX hero, so this one is yours. Book online after verifying with GOVX.`
    : `<b>Heroes fare:</b> only for verified GOVX members (military, veterans, first responders, teachers, medical, government). If that is you, say so in the profile panel.`);
  if (d.tab === 'flights' && getThere(d) != null) {
    const all = d.price_usd + getThere(d), mpd = (d.miles_total / all).toFixed(1);
    const lead = worthTheTrek(d) && !ticked(d) ? '<b>Too good to pass up:</b> still' : mpd >= 20 ? 'Door to door: still' : 'Door to door:';
    parts.push(`${lead} ${mpd} miles per $1 once ${money(getThere(d))} each for getting to ${esc(d.origin)} is added (${money(all)} per person in all).`);
  }
  if (t.n > 1 || t.pass) parts.push(`For ${t.n} traveler${t.n > 1 ? 's' : ''}: <b>${money(t.total)}</b> in fares${t.pass ? " plus the companion's taxes (Companion Pass covers one seat)" : ''}${doorToDoor(d) != null ? `, <b>${money(doorToDoor(d))}</b> with the car` : ''}.`);
  if (cpp > 0 && have > 0) {
    const need = Math.ceil(t.total / (cpp / 100));
    parts.push(have >= need
      ? `Your ${have.toLocaleString()} Chase points cover it through the portal (${need.toLocaleString()} needed, ${(have - need).toLocaleString()} left).`
      : `Your ${have.toLocaleString()} Chase points cover ${money(have * cpp / 100)} through the portal, leaving <b>${money(t.total - have * cpp / 100)}</b> to pay.`);
  }
  return parts.length ? `<div class="fit">${parts.join(' ')}</div>` : '';
}

function metric(d) {
  if (d.tab === 'flights') return `${d.miles_per_dollar >= 30 ? '<span class="metric unicorn">🦄 Unicorn: 30+ miles per $1</span>' : d.miles_per_dollar < 20 ? '<span class="metric look">👀 Worth a look: 15 to 20 miles per $1</span>' : ''}<span class="metric">${d.miles_per_dollar} miles per $1</span><span class="metric">${d.cents_per_mile}¢ per mile</span>`;
  if (d.tab === 'cruises' && d.cruise) return `${d.heroes_fare ? '<span class="metric unicorn">🎖️ Heroes Sail Free: $0 fare</span>' : ''}<span class="metric">${money(d.per_day_usd)} per person per day</span>`;
  if (d.per_night_usd) return `<span class="metric">${money(d.per_night_usd)} per person per night</span>`;
  return '';
}

function math(d) {
  if (d.tab === 'flights') return `${d.miles_total.toLocaleString()} miles ÷ ${money(d.price_usd)} = ${d.miles_per_dollar} miles per $1. ${esc(d.miles_note || '')}`;
  if (d.tab === 'cruises' && d.cruise) {
    const c = d.cruise;
    return `Fare ${money(c.fare_usd)} + taxes and port fees ${money(c.taxes_fees_usd)} + gratuities ${money(c.gratuities_usd)} = ${money(c.fare_usd + c.taxes_fees_usd + c.gratuities_usd)} ÷ ${c.nights} nights = ${money(d.per_day_usd)} a day.`;
  }
  return esc(d.math || '');
}

// Cash and the Chase portal come from the cash price. Award prices are only shown when someone
// actually looked them up (d.award_options), or when you type one into the calculator.
function payRows(d, extra) {
  const cpp = +me().chase_cpp, total = party(d).total;
  const rows = [{ name: 'Cash', cost: money(total), cpp: null }];
  if (cpp > 0) rows.push({ name: `Chase portal (${cpp}¢ per point)`, cost: `${Math.ceil(total / (cpp / 100)).toLocaleString()} pts`, cpp });
  for (const a of [...(d.award_options || []), ...(extra ? [extra] : [])]) {
    rows.push({ name: a.program, cost: `${Number(a.points).toLocaleString()} pts + ${money(a.taxes_usd || 0)}`, cpp: Number((((total - (a.taxes_usd || 0)) / a.points) * 100).toFixed(2)) });
  }
  const best = Math.max(...rows.map(r => r.cpp || 0));
  const awards = rows.filter(r => r.cpp != null);
  return rows.map(r => {
    const win = awards.length > 1 && r.cpp === best ? ' class="win"' : '';
    return `<tr${win}><td>${esc(r.name)}${win ? ' ★ best value' : ''}</td><td>${esc(r.cost)}</td><td>${r.cpp == null ? '' : r.cpp + '¢/pt'}</td></tr>`;
  }).join('');
}

function companion(d) {
  if (d.tab !== 'flights' || !/southwest/i.test(d.airline || '')) return '';
  if (!passLive(me())) return `<dd class="muted">Southwest fare: a Companion Pass would make the second seat taxes only. Add one in the profile panel if you have it.</dd>`;
  return `<dd>With the Companion Pass: two travelers for ${money(d.price_usd)} plus the companion's taxes and fees (shown at checkout).</dd>`;
}

const day = s => new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
// Says plainly where "Book it" lands, so nobody expects a pre-filled cart.
function bookNote(d) {
  const bk = d.booking;
  if (d.tab !== 'flights' || !d.post_url) return '';
  const where = bk && bk.dates
    ? `Book it opens Google Flights for ${esc(d.origin)} to ${esc(bk.to)} on the post's sample dates, ${day(bk.dates.depart)} to ${day(bk.dates.return)}. Pick the fare and Google passes you to the airline's checkout.`
    : `Book it opens Google Flights for this route. The dates are in the deal post; pick the fare and Google passes you to the airline's checkout.`;
  return `<p class="book-note">${where}${bk && bk.promo_code ? ` Promo code needed at checkout: <code>${esc(bk.promo_code)}</code>` : ''}</p>`;
}

function card(d, i) {
  const verified = d.status === 'verified' && d.verified_at;
  const bk = d.booking || {};
  const fl = d.florida || {};
  const issue = `https://github.com/${state.profile.repo}/issues/new?labels=booked&title=${encodeURIComponent('Booked: ' + d.title)}&body=${encodeURIComponent(`Trip: ${d.title}\nPrice: ${money(d.price_usd)} per person\nLink: ${d.book_url}\n\nSubmit this issue to add your gold star.`)}`;
  return `<article class="card" data-i="${i}">
    <div class="card-head">
      <div><h3>${esc(d.title)}</h3><div class="sub">${esc([d.airline || d.operator, d.dates].filter(Boolean).join(' · '))}</div></div>
      <div class="price"><b>${money(d.price_usd)}</b><span>per person, all in</span></div>
    </div>
    ${metric(d)}
    ${fitLine(d)}
    <div><span class="badge ${verified ? 'verified' : 'lead'}">${verified ? 'Verified ' + esc(when(d.verified_at)) : 'Unverified lead · from ' + esc(d.source || 'a deal post')}</span></div>
    <dl>
      <div><dt>The math</dt><dd>${math(d)}</dd><dd class="muted">${esc(d.price_basis || '')}</dd></div>
      <div><dt>${d.goes_active ? 'Goes active' : 'Likely expires'}</dt><dd>${esc((d.goes_active || d.expires || {}).date || 'Unknown')}. ${esc((d.goes_active || d.expires || {}).reason || '')}</dd></div>
      <div><dt>From Florida</dt><dd>${esc(fl.how || 'Not worked out yet.')}</dd><dd>Total trip cost: ${fl.total_trip_cost_usd != null ? money(fl.total_trip_cost_usd) + ' per person' : esc(fl.cost_note || 'not priced yet')}</dd></div>
      <div><dt>Best way to pay</dt>
        <dd><table class="pay"><tbody class="payrows">${payRows(d)}</tbody></table>
          <div class="calc">Found an award price${party(d).n > 1 ? ' for the whole party' : ''}? <input type="number" inputmode="numeric" min="1" placeholder="points" class="pts" aria-label="Award points"> <input type="number" inputmode="decimal" min="0" placeholder="taxes $" class="tax" aria-label="Award taxes in dollars"></div>
        </dd>${companion(d)}
      </div>
    </dl>
    <div class="actions">
      <a class="btn primary" href="${safeUrl(d.book_url)}" target="_blank" rel="noopener">Book it</a>
      ${bk.airline_url ? `<a class="btn ghost" href="${safeUrl(bk.airline_url)}" target="_blank" rel="noopener">${esc(d.airline || 'Airline')} site</a>` : ''}
      ${d.post_url ? `<a class="btn ghost" href="${safeUrl(d.post_url)}" target="_blank" rel="noopener">Deal post</a>` : ''}
      <a class="btn gold" href="${esc(issue)}" target="_blank" rel="noopener">★ We booked it!</a>
    </div>
    ${bookNote(d)}
  </article>`;
}

// Saved searches: per browser, like profiles.
const SKEY = 'wanderwise.searches';
let searches = [];
try { searches = JSON.parse(localStorage.getItem(SKEY)) || []; } catch {}
const saveSearches = () => { try { localStorage.setItem(SKEY, JSON.stringify(searches)); } catch {} };
let filter = { q: '', max: '', tier: '' };
const matches = (d, f) => {
  const text = [d.title, d.destination, d.airline, d.operator].join(' ').toLowerCase();
  if (f.q && !f.q.toLowerCase().split(/\s+/).every(w => text.includes(w))) return false;
  if (f.max && d.price_usd > +f.max) return false;
  if (f.tier && d.tab === 'flights' && d.miles_per_dollar < +f.tier) return false;
  return true;
};
// Miami and Fort Lauderdale deals show without ticking those airports only when they are still a
// Steal (20+ miles per $1) after adding the profile's own estimate of what it costs to get there.
const SOUTH = ['MIA', 'FLL'];
// The profile's car cost (gas, tolls, parking) for reaching the airport, split across the travelers.
const getThere = d => {
  const v = me()[SOUTH.includes(d.origin) ? 'car_cost_south' : 'car_cost_home'];
  return v === '' || v == null ? null : +v / Math.max(1, +me().travelers || 1);
};
const ticked = d => (me().airports || []).includes(d.origin);
const worthTheTrek = d => d.tab === 'flights' && SOUTH.includes(d.origin) && getThere(d) != null && d.miles_total / (d.price_usd + getThere(d)) >= 20;
const fromAirports = d => d.tab !== 'flights' || !d.origin || ticked(d) || worthTheTrek(d);
const searchName = f => [f.q || 'Anywhere', f.max ? `under $${f.max}` : '', f.tier ? `${f.tier}+ mi/$` : ''].filter(Boolean).join(', ');
function renderSaved() {
  $('#saved').innerHTML = searches.length
    ? searches.map((s, i) => { const n = state.deals.filter(d => fromAirports(d) && matches(d, s)).length; return `<span class="chip"><button type="button" data-run="${i}">${esc(searchName(s))} <b>${n}</b></button><button type="button" data-del="${i}" aria-label="Delete saved search ${esc(searchName(s))}">×</button></span>`; }).join('')
    : '<span class="muted small">No saved searches yet. Set a filter, then save it. Each one shows how many deals match today.</span>';
}

const isLook = d => d.tab === 'flights' && d.miles_per_dollar < 20;
const visible = () => state.deals.filter(d => d.tab === state.tab && fromAirports(d) && matches(d, filter)).sort((a, b) => isLook(a) - isLook(b));

function renderMe() {
  const p = me();
  $('#me-name').textContent = p.name || 'Me';
  const bits = [`${p.travelers || 1} traveler${p.travelers > 1 ? 's' : ''}`];
  if (+p.chase_points) bits.push(`${(+p.chase_points).toLocaleString()} Chase`);
  if (+p.southwest_points) bits.push(`${(+p.southwest_points).toLocaleString()} Southwest`);
  if (+p.hyatt_points) bits.push(`${(+p.hyatt_points).toLocaleString()} Hyatt`);
  if (passLive(p)) bits.push('Companion Pass');
  if (p.hero === 'yes') bits.push('GOVX hero');
  $('#me-sum').textContent = bits.join(' · ') + ' · tap to change';
  $('#me-select').innerHTML = book.list.map((x, i) => `<option value="${i}"${i === book.active ? ' selected' : ''}>${esc(x.name || 'Unnamed')}</option>`).join('');
  $('#me-del').disabled = book.list.length < 2;
}
function fillForm() {
  const p = me(), f = $('#me-form');
  for (const el of f.elements) if (el.name && el.name in p) el.value = p[el.name];
  $('#me-airports').innerHTML = ALL_AIRPORTS.map(a => `<label><input type="checkbox" value="${a}"${(p.airports || []).includes(a) ? ' checked' : ''}> ${a}</label>`).join('');
}
function refresh() { saveBook(); renderMe(); render(); renderLoyalty(); }

function render() {
  const list = visible();
  const hidden = state.deals.filter(d => d.tab === state.tab && matches(d, filter)).length - list.length;
  renderSaved();
  $('#deals').innerHTML = (list.some(d => !isLook(d)) ? '' : `<div class="empty">${EMPTY[state.tab]}</div>`) +
    list.map((d, i) => (isLook(d) && (i === 0 || !isLook(list[i - 1])) ? '<h2 class="divider">Worth a look <small>15 to 20 miles per $1. Good, not gasp-worthy. Never in the top 5.</small></h2>' : '') + card(d, i)).join('') +
    (hidden ? `<p class="hidden-note">${hidden} more deal${hidden > 1 ? 's' : ''} hidden: not from ${esc(me().name)}'s airports, and not still a Steal after the cost of getting there. Tick more airports in the profile to see them.</p>` : '');
  document.querySelectorAll('.tabs button').forEach(b => {
    b.setAttribute('aria-selected', b.dataset.tab === state.tab);
    const n = state.deals.filter(d => d.tab === b.dataset.tab).length;
    b.querySelector('.n').textContent = n ? `(${n})` : '';
  });
  $('#manual').innerHTML = (state.sources.manual || []).filter(m => m.tab === state.tab)
    .map(m => `<li><a href="${safeUrl(m.url)}" target="_blank" rel="noopener">${esc(m.name)}</a><small>${esc(m.why)}</small></li>`).join('') || '<li class="muted">Nothing to check by hand for this tab.</li>';
}

function renderLoyalty() {
  const p = state.profile, m = me(), unset = '<span class="unset">not set, add it in the profile panel</span>';
  const mine = { 'Chase Ultimate Rewards': +m.chase_cpp > 0 ? `${(+m.chase_points || 0).toLocaleString()} points, ${m.chase_cpp}¢ each in the portal` : 'No Chase card', 'Southwest Rapid Rewards': +m.southwest_points ? `${(+m.southwest_points).toLocaleString()} points` : null, 'Cruise loyalty': m.cruise_status || null };
  $('#loyalty').innerHTML = (p.loyalty || []).map(l => `<div class="loy">
      <strong>${esc(l.program)}</strong>
      <div>${esc(m.name)} now: ${mine[l.program] ? esc(mine[l.program]) : l.status ? esc(l.status) : unset}</div>
      ${l.next_tier ? `<div>Next tier worth reaching: ${esc(l.next_tier)}</div>` : ''}
      ${l.unlocks ? `<div>Unlocks: ${esc(l.unlocks)}</div>` : ''}
      ${l.cheapest_path ? `<div>Cheapest path: ${esc(l.cheapest_path)}</div>` : ''}
      ${l.check_url ? `<a href="${safeUrl(l.check_url)}" target="_blank" rel="noopener">Program page</a>` : ''}
    </div>`).join('') +
    `<div class="loy"><strong>Southwest Companion Pass</strong><div>${passLive(m) ? 'Active' + (m.companion_expires ? ', expires ' + esc(m.companion_expires) : '') : m.companion_active === 'yes' ? 'Expired ' + esc(m.companion_expires) : 'None'}</div></div>` +
    `<div class="loy"><strong>Status matches to check</strong><ul class="links">${(p.status_match_links || []).map(s => `<li><a href="${safeUrl(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`).join('')}</ul><div class="muted">Open offers are not auto-checked. Confirm on the program's own page.</div></div>`;
}

$('#search-form').addEventListener('input', () => { filter = { q: $('#q').value.trim(), max: $('#max').value, tier: $('#tier').value }; render(); });
$('#search-form').addEventListener('submit', e => {
  e.preventDefault();
  if (!filter.q && !filter.max && !filter.tier) return;
  if (!searches.some(s => searchName(s) === searchName(filter))) searches.push({ ...filter });
  saveSearches(); renderSaved();
});
$('#saved').addEventListener('click', e => {
  const run = e.target.closest('[data-run]'), del = e.target.closest('[data-del]');
  if (del) { searches.splice(+del.dataset.del, 1); saveSearches(); renderSaved(); }
  if (run) { filter = { ...searches[+run.dataset.run] }; $('#q').value = filter.q; $('#max').value = filter.max; $('#tier').value = filter.tier; render(); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('.tabs button');
  if (b) { state.tab = b.dataset.tab; render(); }
});
$('#me-form').addEventListener('input', e => {
  const p = me();
  if (e.target.type === 'checkbox') p.airports = [...document.querySelectorAll('#me-airports input:checked')].map(x => x.value);
  else if (e.target.name) p[e.target.name] = e.target.value;
  refresh();
});
$('#me-select').addEventListener('change', e => { book.active = +e.target.value; fillForm(); refresh(); });
$('#me-new').addEventListener('click', () => { book.list.push(blank('Friend ' + book.list.length)); book.active = book.list.length - 1; fillForm(); refresh(); $('#me-form').elements.name.select(); });
$('#me-del').addEventListener('click', () => { if (book.list.length > 1 && confirm(`Delete the profile "${me().name}"?`)) { book.list.splice(book.active, 1); book.active = 0; fillForm(); refresh(); } });
document.addEventListener('input', e => {
  const cardEl = e.target.closest('.card');
  if (!cardEl || !e.target.closest('.calc')) return;
  const d = visible()[+cardEl.dataset.i];
  const pts = +cardEl.querySelector('.pts').value, tax = +cardEl.querySelector('.tax').value || 0;
  cardEl.querySelector('.payrows').innerHTML = payRows(d, pts > 0 ? { program: 'Your award price', points: pts, taxes_usd: tax } : null);
});

// Everything on the page comes from these five files; loadAll() can be called again to refresh in place.
function loadAll() {
  return Promise.all([load('deals.json'), load('stars.json'), load('profile.json'), load('sources.json'), load('history.json').catch(() => [])]).then(([deals, stars, profile, sources, history]) => {
    const first = !book.list.length;
    state = { ...state, deals: deals.deals || [], profile, sources, updatedAt: deals.updated_at || null };
    if (first) { loadBook(profile); fillForm(); }
    renderMe();
    const n = (stars.stars || []).length, goal = stars.goal || 500;
    $('#star-count').textContent = n;
    $('#star-goal').textContent = goal;
    $('#star-bar').style.width = Math.min(100, (n / goal) * 100) + '%';
    renderStamp();
    $('#health').innerHTML = (deals.source_status || []).map(s => `<li>${s.ok ? '✓' : '✗'} ${esc(s.name)}<small>${esc(s.note)}</small></li>`).join('');
    $('#iterations').innerHTML = history.length ? history.slice(0, 30).map(h => `<li><strong>${esc(when(h.at))}</strong>
      <div>${h.total} deal${h.total === 1 ? '' : 's'} on the board, ${h.top_tier} at 20+ mi/$. ${h.rejected} rejected.</div>
      ${h.added.length ? `<div class="in">+ ${h.added.map(esc).join('<br>+ ')}</div>` : ''}
      ${h.removed.length ? `<div class="out">− ${h.removed.map(esc).join('<br>− ')}</div>` : ''}
      ${!h.added.length && !h.removed.length ? '<div class="muted">No change.</div>' : ''}
      ${h.sources.some(s => s.startsWith('failed')) ? `<div class="out">${h.sources.filter(s => s.startsWith('failed')).map(esc).join('<br>')}</div>` : ''}</li>`).join('') : '<li class="muted">No runs logged yet. The first entry appears after the next hunt.</li>';
    render();
    renderLoyalty();
    return deals;
  });
}

// Timestamp: when the deals on screen were last hunted, and how long ago that was.
const ago = t => {
  const m = Math.max(0, Math.round((Date.now() - new Date(t)) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} hr ${m % 60} min ago` : `${Math.floor(m / 1440)} days ago`;
};
function renderStamp() {
  $('#updated').textContent = state.updatedAt ? `Last updated ${when(state.updatedAt)}` : 'No hunt on record yet';
  $('#updated-ago').textContent = state.updatedAt ? `${ago(state.updatedAt)} · the robot also checks every hour` : '';
}
setInterval(renderStamp, 30000);

// Update now: starts a fresh hunt on GitHub Actions, shows how long is left, then swaps in the results.
// GitHub will only start a run for someone holding a key, so a token (Actions: read and write on this
// one repo) is kept in this browser. Without one the button just reloads the latest hourly results.
const TKEY = 'wanderwise.key';
const WORKFLOW = 'daily.yml';
const DEFAULT_SECONDS = 90;
let token = '';
try { token = localStorage.getItem(TKEY) || ''; } catch {}
let busy = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const span = s => (s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} sec` : `${s} sec`);
const say = (text, bad) => { const el = $('#update-msg'); el.textContent = text; el.classList.toggle('bad', !!bad); };
function renderKey() {
  $('#key-clear').hidden = !token;
  $('#key-input').placeholder = token ? 'Key saved. Paste a new one to replace it.' : 'github_pat_…';
  $('#key-panel').querySelector('summary').textContent = token ? 'On-demand hunts are set up' : 'One-time setup for on-demand hunts';
}
async function gh(path, opts = {}) {
  const res = await fetch(`https://api.github.com/repos/${state.profile.repo}${path}`, {
    ...opts,
    cache: 'no-store',
    headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' }
  });
  if (!res.ok) throw Object.assign(new Error(`GitHub said ${res.status}`), { status: res.status });
  return res.status === 204 ? null : res.json();
}
function setBar(pct) {
  $('#update-bar').style.width = pct + '%';
  $('#update-bar').parentElement.setAttribute('aria-valuenow', Math.round(pct));
}
// How long recent hunts took, start to published, so the countdown is based on this repo's own history.
async function usualSeconds() {
  try {
    const { workflow_runs: runs } = await gh(`/actions/workflows/${WORKFLOW}/runs?status=success&per_page=15`);
    const secs = runs.filter(r => r.event !== 'push').map(r => (new Date(r.updated_at) - new Date(r.run_started_at)) / 1000).filter(s => s > 5 && s < 1800).slice(0, 7).sort((a, b) => a - b);
    return secs.length ? Math.round(secs[Math.floor(secs.length / 2)]) + 10 : DEFAULT_SECONDS;
  } catch { return DEFAULT_SECONDS; }
}
async function softRefresh() {
  const before = state.updatedAt;
  await loadAll();
  return state.updatedAt !== before;
}
async function freshHunt() {
  const before = state.updatedAt, started = Date.now();
  let stage = 'Asking GitHub to start the hunt', total = DEFAULT_SECONDS, done = false;
  const tick = setInterval(() => {
    if (done) return;
    const gone = Math.round((Date.now() - started) / 1000), left = total - gone;
    setBar(Math.min(96, (gone / total) * 100));
    say(left > 3 ? `${stage}. About ${span(left)} left.` : `${stage}. Nearly there, this one is running a little long (${span(gone)} so far).`);
  }, 1000);
  try {
    total = await usualSeconds();
    await gh(`/actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { quiet: 'true' } }) });
    stage = 'Waiting for the robot to wake up';
    let run = null;
    for (let i = 0; i < 30 && !run; i++) {
      await sleep(3000);
      const { workflow_runs: runs } = await gh(`/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&per_page=5`);
      run = runs.find(r => new Date(r.created_at) >= started - 15000) || null;
    }
    if (!run) throw new Error('The hunt never started');
    while (run.status !== 'completed') {
      if (Date.now() - started > 15 * 60000) throw new Error('The hunt is taking far too long');
      await sleep(5000);
      run = await gh(`/actions/runs/${run.id}`);
      const { jobs } = await gh(`/actions/runs/${run.id}/jobs`).catch(() => ({ jobs: [] }));
      const live = jobs.find(j => j.status === 'in_progress');
      stage = run.status === 'queued' && !live ? 'In line behind another hunt' : live && live.name === 'deploy' ? 'Publishing the fresh page' : 'Reading the deal feeds and re-checking fares';
    }
    if (run.conclusion !== 'success') throw Object.assign(new Error(`The hunt ended as "${run.conclusion}"`), { url: run.html_url });
    stage = 'Fetching the fresh results';
    for (let i = 0; i < 20; i++) { // the published page can lag the run by a few seconds
      await loadAll();
      if (state.updatedAt !== before) break;
      await sleep(3000);
    }
    done = true; setBar(100);
    say(state.updatedAt !== before ? `Fresh as of ${when(state.updatedAt)}. That took ${span(Math.round((Date.now() - started) / 1000))}.` : 'The hunt finished, but the page has not caught up yet. Tap again in a minute.', state.updatedAt === before);
  } catch (e) {
    done = true;
    if (e.status === 401 || e.status === 403 || e.status === 404) { say('GitHub turned the key away. Check it covers this repo with Actions: Read and write, then save it again.', true); $('#key-panel').open = true; }
    else if (e.status === 422) say('GitHub would not start the hunt. The newest workflow may not be on the main branch yet.', true);
    else say(`${e.message}. Still showing the last good results from ${when(before)}.`, true);
  } finally { clearInterval(tick); }
}
$('#update-btn').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  const btn = $('#update-btn');
  btn.disabled = true; btn.textContent = '↻ Updating…';
  $('#update-progress').hidden = false; setBar(4);
  try {
    if (token) await freshHunt();
    else {
      say('Checking for the latest hourly hunt…');
      const changed = await softRefresh();
      setBar(100);
      say(changed ? `Pulled in a newer hunt, from ${when(state.updatedAt)}.` : `Already showing the newest hourly hunt, from ${when(state.updatedAt)}. To run a fresh one right now, do the one-time setup below.`);
      if (!changed) $('#key-panel').open = true;
    }
  } catch { say('Could not reach the deal files. Check your connection and try again.', true); }
  await sleep(900);
  $('#update-progress').hidden = true; setBar(0);
  btn.disabled = false; btn.textContent = '↻ Update now';
  busy = false;
});
$('#key-form').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('#key-input').value.trim();
  if (!v) return;
  token = v; $('#key-input').value = '';
  try { localStorage.setItem(TKEY, token); } catch {}
  renderKey(); $('#key-panel').open = false;
  say('Key saved. Tap Update now to run a fresh hunt.');
});
$('#key-clear').addEventListener('click', () => {
  token = '';
  try { localStorage.removeItem(TKEY); } catch {}
  renderKey(); say('Key forgotten on this device.');
});
renderKey();

loadAll().catch(() => { $('#deals').innerHTML = '<div class="empty">Could not load the deal files. Try a refresh.</div>'; $('#updated').textContent = 'Could not load'; });
