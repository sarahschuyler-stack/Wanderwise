const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^https:\/\//.test(u || '') ? esc(u) : '#');
const money = n => (n == null ? 'n/a' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const when = t => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }) + ' ET';
const load = f => fetch(f, { cache: 'no-store' }).then(r => r.json());
const EMPTY = {
  flights: 'No flight cleared 20 miles per dollar today. The bar is high on purpose.',
  cruises: 'No cruise under $40 a day, all in, has been confirmed yet. Try the manual links below.',
  allinclusive: 'No all-inclusive steals confirmed yet. Try the manual links below.',
  other: 'No status matches, transfer bonuses or oddities logged yet.'
};
let state = { tab: 'flights', deals: [], profile: {}, sources: {} };

function metric(d) {
  if (d.tab === 'flights') return `<span class="metric">${d.miles_per_dollar} miles per $1</span><span class="metric">${d.cents_per_mile}¢ per mile</span>`;
  if (d.tab === 'cruises' && d.cruise) return `<span class="metric">${money(d.per_day_usd)} per person per day</span>`;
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
  const cpp = state.profile.chase_portal_cents_per_point || 1.25;
  const rows = [
    { name: 'Cash', cost: money(d.price_usd), cpp: null },
    { name: `Chase portal (${cpp}¢ per point)`, cost: `${Math.round(d.price_usd / (cpp / 100)).toLocaleString()} pts`, cpp }
  ];
  for (const a of [...(d.award_options || []), ...(extra ? [extra] : [])]) {
    rows.push({ name: a.program, cost: `${Number(a.points).toLocaleString()} pts + ${money(a.taxes_usd || 0)}`, cpp: Number((((d.price_usd - (a.taxes_usd || 0)) / a.points) * 100).toFixed(2)) });
  }
  const best = Math.max(...rows.map(r => r.cpp || 0));
  const awards = rows.filter(r => r.cpp != null);
  return rows.map(r => {
    const win = awards.length > 1 && r.cpp === best ? ' class="win"' : '';
    return `<tr${win}><td>${esc(r.name)}${win ? ' ★ best value' : ''}</td><td>${esc(r.cost)}</td><td>${r.cpp == null ? '' : r.cpp + '¢/pt'}</td></tr>`;
  }).join('');
}

function companion(d) {
  const c = state.profile.companion || {};
  if (d.tab !== 'flights' || !/southwest/i.test(d.airline || '')) return '';
  if (!c.active) return `<dd class="muted">Southwest fare: a Companion Pass would make the second seat taxes only. Set it in profile.json if you have one.</dd>`;
  return `<dd>With your Companion Pass: two travelers for ${money(d.price_usd)} plus the companion's taxes and fees (shown at checkout).</dd>`;
}

function card(d, i) {
  const verified = d.status === 'verified' && d.verified_at;
  const fl = d.florida || {};
  const issue = `https://github.com/${state.profile.repo}/issues/new?labels=booked&title=${encodeURIComponent('Booked: ' + d.title)}&body=${encodeURIComponent(`Trip: ${d.title}\nPrice: ${money(d.price_usd)} per person\nLink: ${d.book_url}\n\nSubmit this issue to add your gold star.`)}`;
  return `<article class="card" data-i="${i}">
    <div class="card-head">
      <div><h3>${esc(d.title)}</h3><div class="sub">${esc([d.airline || d.operator, d.dates].filter(Boolean).join(' · '))}</div></div>
      <div class="price"><b>${money(d.price_usd)}</b><span>per person, all in</span></div>
    </div>
    ${metric(d)}
    <div><span class="badge ${verified ? 'verified' : 'lead'}">${verified ? 'Verified ' + esc(when(d.verified_at)) : 'Unverified lead · from ' + esc(d.source || 'a deal post')}</span></div>
    <dl>
      <div><dt>The math</dt><dd>${math(d)}</dd><dd class="muted">${esc(d.price_basis || '')}</dd></div>
      <div><dt>${d.goes_active ? 'Goes active' : 'Likely expires'}</dt><dd>${esc((d.goes_active || d.expires || {}).date || 'Unknown')}. ${esc((d.goes_active || d.expires || {}).reason || '')}</dd></div>
      <div><dt>From Florida</dt><dd>${esc(fl.how || 'Not worked out yet.')}</dd><dd>Total trip cost: ${fl.total_trip_cost_usd != null ? money(fl.total_trip_cost_usd) + ' per person' : esc(fl.cost_note || 'not priced yet')}</dd></div>
      <div><dt>Best way to pay</dt>
        <dd><table class="pay"><tbody class="payrows">${payRows(d)}</tbody></table>
          <div class="calc">Found an award price? <input type="number" inputmode="numeric" min="1" placeholder="points" class="pts" aria-label="Award points"> <input type="number" inputmode="decimal" min="0" placeholder="taxes $" class="tax" aria-label="Award taxes in dollars"></div>
        </dd>${companion(d)}
      </div>
    </dl>
    <div class="actions">
      <a class="btn primary" href="${safeUrl(d.book_url)}" target="_blank" rel="noopener">${verified ? 'Book it' : 'See the deal'}</a>
      ${d.search_url ? `<a class="btn ghost" href="${safeUrl(d.search_url)}" target="_blank" rel="noopener">Check live price</a>` : ''}
      <a class="btn gold" href="${esc(issue)}" target="_blank" rel="noopener">★ We booked it!</a>
    </div>
  </article>`;
}

function render() {
  const list = state.deals.filter(d => d.tab === state.tab);
  $('#deals').innerHTML = list.length ? list.map(card).join('') : `<div class="empty">${EMPTY[state.tab]}</div>`;
  document.querySelectorAll('.tabs button').forEach(b => {
    b.setAttribute('aria-selected', b.dataset.tab === state.tab);
    const n = state.deals.filter(d => d.tab === b.dataset.tab).length;
    b.querySelector('.n').textContent = n ? `(${n})` : '';
  });
  $('#manual').innerHTML = (state.sources.manual || []).filter(m => m.tab === state.tab)
    .map(m => `<li><a href="${safeUrl(m.url)}" target="_blank" rel="noopener">${esc(m.name)}</a><small>${esc(m.why)}</small></li>`).join('') || '<li class="muted">Nothing to check by hand for this tab.</li>';
}

function renderLoyalty() {
  const p = state.profile, unset = '<span class="unset">not set, edit profile.json</span>';
  const c = p.companion || {};
  $('#loyalty').innerHTML = (p.loyalty || []).map(l => `<div class="loy">
      <strong>${esc(l.program)}</strong>
      <div>Status now: ${l.status ? esc(l.status) : unset}</div>
      <div>Next tier worth reaching: ${l.next_tier ? esc(l.next_tier) : unset}</div>
      ${l.unlocks ? `<div>Unlocks: ${esc(l.unlocks)}</div>` : ''}
      ${l.cheapest_path ? `<div>Cheapest path: ${esc(l.cheapest_path)}</div>` : ''}
      ${l.check_url ? `<a href="${safeUrl(l.check_url)}" target="_blank" rel="noopener">Program page</a>` : ''}
    </div>`).join('') +
    `<div class="loy"><strong>${esc(c.program || 'Companion fare')}</strong><div>${c.active ? 'Active' + (c.expires ? ', expires ' + esc(c.expires) : '') : unset}</div></div>` +
    `<div class="loy"><strong>Status matches to check</strong><ul class="links">${(p.status_match_links || []).map(s => `<li><a href="${safeUrl(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`).join('')}</ul><div class="muted">Open offers are not auto-checked. Confirm on the program's own page.</div></div>`;
}

document.addEventListener('click', e => {
  const b = e.target.closest('.tabs button');
  if (b) { state.tab = b.dataset.tab; render(); }
});
document.addEventListener('input', e => {
  const cardEl = e.target.closest('.card');
  if (!cardEl || !e.target.closest('.calc')) return;
  const d = state.deals.filter(x => x.tab === state.tab)[+cardEl.dataset.i];
  const pts = +cardEl.querySelector('.pts').value, tax = +cardEl.querySelector('.tax').value || 0;
  cardEl.querySelector('.payrows').innerHTML = payRows(d, pts > 0 ? { program: 'Your award price', points: pts, taxes_usd: tax } : null);
});

Promise.all([load('deals.json'), load('stars.json'), load('profile.json'), load('sources.json')]).then(([deals, stars, profile, sources]) => {
  state = { ...state, deals: deals.deals || [], profile, sources };
  const n = (stars.stars || []).length, goal = stars.goal || 500;
  $('#star-count').textContent = n;
  $('#star-goal').textContent = goal;
  $('#star-bar').style.width = Math.min(100, (n / goal) * 100) + '%';
  $('#updated').textContent = deals.updated_at ? `Last checked ${when(deals.updated_at)}` : '';
  $('#health').innerHTML = (deals.source_status || []).map(s => `<li>${s.ok ? '✓' : '✗'} ${esc(s.name)}<small>${esc(s.note)}</small></li>`).join('');
  render();
  renderLoyalty();
}).catch(() => { $('#deals').innerHTML = '<div class="empty">Could not load the deal files. Try a refresh.</div>'; });
