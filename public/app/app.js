import { api, getPosition, formatTime, formatDateLong, formatDateShort, formatWeekRange, formatNightRange, countNights, visDatoPåNorsk, icon } from '/shared/api.js';

const root = document.getElementById('root');
let user = null;

// ── Hjelpere ─────────────────────────────────────────────────
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
// Escaper tekst før den settes inn som HTML (menytekst kommer fra tolket PDF).
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = el(`<div class="toast">${msg}</div>`);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}
const go = (hash) => { location.hash = hash; };

// Tidsriktig hilsen basert på klokkeslettet.
function greeting(d = new Date()) {
  const h = d.getHours();
  if (h >= 23 || h < 5) return 'God natt';
  if (h < 10) return 'God morgen';
  if (h < 14) return 'God formiddag';
  if (h < 18) return 'God ettermiddag';
  return 'God kveld';
}

// ── Oppstart ─────────────────────────────────────────────────
init();
async function init() {
  try {
    const data = await api('/api/auth/me');
    user = data.user;
    if (user.role === 'admin') { location.href = '/admin/'; return; }
  } catch { user = null; }
  window.addEventListener('hashchange', render);
  render();
}

function render() {
  if (!user) return renderLogin();
  if (user.mustChangePassword) return renderChangePassword();
  const route = (location.hash || '#/').slice(2);
  if (route.startsWith('planlegg')) return renderPlanlegg();
  if (route.startsWith('gjest')) return renderGjest();
  if (route.startsWith('brannliste')) return renderBrannliste();
  if (route.startsWith('andakt')) return renderAndakt();
  if (route.startsWith('middag')) return renderMiddag();
  if (route.startsWith('internat/prikker')) return renderMinePrikker();
  if (route.startsWith('internat')) return renderInternat();
  return renderDashboard();
}

// ── 1.1 Innlogging ───────────────────────────────────────────
function renderLogin() {
  root.innerHTML = '';
  const screen = el(`
    <div class="screen fadein" style="justify-content:center">
      <div class="pad" style="padding:0 26px">
        <img src="/shared/logo.svg" alt="Kongshaug" style="width:210px;height:auto;display:block;margin-bottom:48px" />
        <div class="h1">Logg inn</div>
        <p class="sub" style="margin:6px 0 24px">Brannliste, andakt og middag for elever.</p>
        <div id="feideBox"></div>
        <form id="loginForm">
          <label class="field-label">Brukernavn</label>
          <input class="field" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required />
          <label class="field-label" style="margin-top:16px">Passord</label>
          <input class="field" name="password" type="password" autocomplete="current-password" required />
          <p id="err" style="color:var(--red-ink);font-size:14px;font-weight:500;margin:14px 0 0;display:none"></p>
          <button class="btn btn-primary" type="submit" style="width:100%;height:56px;font-size:17px;margin-top:22px">Logg inn</button>
        </form>
        <p style="font-size:13px;color:var(--muted-2);text-align:center;margin:16px 0 0;line-height:1.5">Elever får utdelt bruker av administrasjonen.</p>
        <p style="font-size:13px;text-align:center;margin:12px 0 0"><a href="/personvern/" target="_blank" style="color:var(--muted-2);font-weight:400">Personvernerklæring</a></p>
      </div>
    </div>`);
  root.appendChild(screen);
  const form = screen.querySelector('#loginForm');
  const err = screen.querySelector('#err');

  // Vis en feilmelding hvis vi nettopp kom tilbake fra Feide med en feil.
  const feideErr = new URLSearchParams(location.search).get('feide_error');
  if (feideErr) { err.textContent = feideErr; err.style.display = 'block'; history.replaceState(null, '', '/app/'); }

  // Vis «Logg inn med Feide» hvis skolen har aktivert det.
  api('/api/config').then((cfg) => {
    if (!cfg.feide) return;
    screen.querySelector('#feideBox').innerHTML = `
      <a href="/api/auth/feide/login" class="btn" style="width:100%;height:54px;font-size:16px;background:var(--plum);color:#fff;text-decoration:none;margin-bottom:6px">Logg inn med Feide</a>
      <div style="display:flex;align-items:center;gap:12px;color:var(--muted-2);font-size:13px;margin:14px 0 18px"><div style="flex:1;height:1px;background:var(--line-2)"></div>eller<div style="flex:1;height:1px;background:var(--line-2)"></div></div>`;
  }).catch(() => {});
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.style.display = 'none';
    const btn = form.querySelector('button');
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
    try {
      const data = await api('/api/auth/login', { method: 'POST', body: {
        username: form.username.value, password: form.password.value } });
      user = data.user;
      if (user.role === 'admin') { location.href = '/admin/'; return; }
      go('/');
      render();
    } catch (ex) {
      err.textContent = ex.message; err.style.display = 'block';
      btn.disabled = false; btn.textContent = 'Logg inn';
    }
  });
}

// Påtvunget passordbytte ved første innlogging
function renderChangePassword() {
  root.innerHTML = '';
  const screen = el(`
    <div class="screen fadein" style="justify-content:center">
      <div class="pad" style="padding:0 26px">
        <img src="/shared/logo.svg" alt="Kongshaug" style="width:170px;height:auto;display:block;margin-bottom:40px" />
        <div class="h1">Velg ditt eget passord</div>
        <p class="sub" style="line-height:1.5;margin:10px 0 22px">Du logget inn med et midlertidig passord fra skolen. Velg et nytt passord som bare du kjenner.</p>
        <form id="cpf">
          <label class="field-label">Nytt passord</label>
          <input class="field" name="p1" type="password" autocomplete="new-password" required />
          <label class="field-label" style="margin-top:16px">Gjenta nytt passord</label>
          <input class="field" name="p2" type="password" autocomplete="new-password" required />
          <p class="sub" style="margin:10px 2px 0">Minst 8 tegn.</p>
          <p id="err" style="color:var(--red-ink);font-size:14px;font-weight:500;margin:14px 0 0;display:none"></p>
          <button class="btn btn-primary" type="submit" style="width:100%;height:56px;font-size:17px;margin-top:22px">Lagre og fortsett</button>
        </form>
      </div>
    </div>`);
  root.appendChild(screen);
  const form = screen.querySelector('#cpf');
  const err = screen.querySelector('#err');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.style.display = 'none';
    if (form.p1.value !== form.p2.value) { err.textContent = 'Passordene er ikke like'; err.style.display = 'block'; return; }
    if (form.p1.value.length < 8) { err.textContent = 'Passordet må ha minst 8 tegn'; err.style.display = 'block'; return; }
    const btn = form.querySelector('button'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
    try {
      await api('/api/auth/change-password', { method: 'POST', body: { newPassword: form.p1.value } });
      user.mustChangePassword = false;
      go('/'); render();
    } catch (ex) { err.textContent = ex.message; err.style.display = 'block'; btn.disabled = false; btn.textContent = 'Lagre og fortsett'; }
  });
}

// Bunn-navigasjon
function tabbar(active) {
  const tab = (id, label, ic, hash, farge) => `
    <button class="tab ${active === id ? 'active' : ''}" ${active === id ? 'aria-current="page"' : ''} style="--dot:var(--${farge})" data-go="${hash}">${ic}<span>${label}</span></button>`;
  const bar = el(`<div class="tabbar">
    ${tab('home', 'Hjem', icon.home, '/', 'plum')}
    ${tab('brann', 'Brannliste', icon.flame, '/brannliste', 'dot-coral')}
    ${tab('andakt', 'Andakt', icon.book, '/andakt', 'dot-blue')}
    ${tab('middag', 'Middag', icon.food, '/middag', 'dot-yellow')}
    ${tab('internat', 'Internat', icon.broom, '/internat', 'dot-green')}
  </div>`);
  bar.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
  return bar;
}

// ── 1.2 Dashboard ────────────────────────────────────────────
async function renderDashboard() {
  root.innerHTML = '';
  const today = ymd(new Date());
  const screen = el(`<div class="screen fadein"><div style="flex:1;overflow:auto" class="noscroll" id="body"></div></div>`);
  const body = screen.querySelector('#body');
  const rad = (id, navn, farge, hash) => `
    <button class="rad" data-go="${hash}"><span class="note" style="--dot:var(--dot-${farge})"></span>
      <div><div class="navn">${navn}</div><div class="verdi" id="${id}">Laster…</div></div><span class="chev">${icon.next}</span></button>`;
  body.innerHTML = `
    <div class="pad" style="padding-top:26px">
      <div class="h1" style="font-size:27px">${greeting()}, ${esc(user.fullName.split(' ')[0])}</div>
      <div class="sub" style="margin-top:3px">${formatDateLong(today)}</div>
      <div id="guestStatus"></div>
      <div id="dutyBanners"></div>
      <div class="dag" style="margin-top:22px">
        ${rad('fireStatus', 'Brannliste i kveld', 'coral', '/brannliste')}
        ${rad('andaktStatus', 'Andakt i dag', 'blue', '/andakt')}
        <div id="todayMenu" style="display:contents"></div>
      </div>
      <div id="geo" class="status" style="margin-top:14px">Sjekker posisjon…</div>
      <div style="margin-top:34px"><button class="linkbtn" id="logout" style="font-size:15px;padding:8px 0">Logg ut</button></div>
    </div>`;
  screen.appendChild(tabbar('home'));
  root.appendChild(screen);

  body.querySelectorAll('[data-go]').forEach((c) => c.addEventListener('click', () => go(c.dataset.go)));
  body.querySelector('#logout').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' }); user = null; go('/'); render();
  });

  // Status
  const status = (tone, tekst) => `<span class="status ${tone}" style="font-size:15px">${tekst}</span>`;
  api('/api/firelist/status').then((s) => {
    body.querySelector('#fireStatus').innerHTML = s.homeDweller ? 'Du står som hjemme hver natt'
      : s.status === 'present' ? status('green', `Registrert kl. ${formatTime(s.checkedAt)}`)
      : s.status === 'away' ? 'Meldt borte i natt'
      : status('red', 'Ikke registrert');
  });
  api('/api/andakt/status').then((s) => {
    body.querySelector('#andaktStatus').innerHTML = !s.registered ? 'Ikke registrert ennå'
      : s.status === 'late' ? status('amber', 'Registrert for sent')
      : status('green', `Registrert kl. ${formatTime(s.checkedAt)}`);
  });

  // Ukestjeneste: tydelig kort i tjenesteuken, diskret varsel uken før. Samme
  // oppsett for kjøkkentjeneste og internatvask. Har eleven begge deler, kommer
  // denne uken alltid før neste uke – det som haster skal stå øverst.
  const kinds = Object.entries(DUTY_KINDS);
  Promise.all(kinds.map(([, cfg]) => api(`${cfg.base}/me`).catch(() => null)))
    .then((svar) => {
      const denne = [], neste = [];
      kinds.forEach(([, cfg], i) => {
        const d = svar[i];
        if (d?.thisWeek) {
          denne.push(`
            <div class="banner pill-amber" data-go="${cfg.href}" style="cursor:pointer;margin-top:14px;border:1px solid var(--amber-line)">
              <div><div style="font-size:16px;font-weight:600">Du har ${cfg.liten} denne uken</div>
                <div style="margin-top:2px">Uke ${d.thisWeek.isoWeek} · ${formatWeekRange(d.thisWeek.weekStart, d.thisWeek.weekEnd)}${dutyPartners(d.thisWeek)}${dutyTaskSummary(d.thisWeek)}</div></div>
            </div>`);
        } else if (d?.nextWeek) {
          neste.push(`
            <div class="banner pill-grey" data-go="${cfg.href}" style="cursor:pointer;margin-top:14px">
              Du har ${cfg.liten} neste uke · uke ${d.nextWeek.isoWeek}
            </div>`);
        }
      });
      const box = body.querySelector('#dutyBanners');
      box.innerHTML = denne.join('') + neste.join('');
      box.querySelectorAll('[data-go]').forEach((c) => c.addEventListener('click', () => go(c.dataset.go)));
    });

  // Gjeste-status: venter på godkjenning / godkjent (med tildelt internat+rom).
  api('/api/firelist/guests/me').then((d) => {
    const guests = (d.guests || []);
    if (!guests.length) return;
    const box = body.querySelector('#guestStatus');
    box.innerHTML = guests.map((g) => {
      const dates = g.startDate === g.endDate ? formatDateShort(g.startDate) : formatDateShort(g.startDate) + ' – ' + formatDateShort(g.endDate);
      if (g.status === 'approved') {
        const place = g.dorm ? `${esc(g.dorm)}${g.room ? ' · rom ' + esc(g.room) : ''} · ` : '';
        return `<div class="banner pill-green" data-go="/gjest" style="cursor:pointer;margin-top:12px">${icon.check} Gjest godkjent: ${esc(g.guestName)} · ${place}${dates}</div>`;
      }
      return `<div class="banner pill-amber" data-go="/gjest" style="cursor:pointer;margin-top:12px">${icon.clock} Gjest venter på godkjenning: ${esc(g.guestName)} · ${dates}</div>`;
    }).join('');
    box.querySelectorAll('[data-go]').forEach((c) => c.addEventListener('click', () => go(c.dataset.go)));
  }).catch(() => {});

  // I dag: middagsrett + nattens internatvakt (fra ukemenyen)
  api('/api/menus/today').then((t) => {
    if (!t.dinner && !t.guard) return; // ingenting å vise
    const box = body.querySelector('#todayMenu');
    // Middagen fører til Middag-fanen; internatvakten er bare til opplysning.
    const deler = [];
    if (t.dinner) deler.push(`
      <button class="rad" data-go="/middag"><span class="note" style="--dot:var(--dot-yellow)"></span>
        <div><div class="navn">Middag</div><div class="verdi">${esc(t.dinner.dishes.join(', '))}${t.dinner.note ? `<br>${esc(t.dinner.note)}` : ''}</div></div><span class="chev">${icon.next}</span></button>`);
    if (t.guard) deler.push(`
      <div class="rad"><span class="note" style="--dot:var(--dot-green)"></span>
        <div><div class="navn">Internatvakt i natt</div><div class="verdi">${esc(t.guard.name)}</div></div></div>`);
    box.innerHTML = deler.join('');
    box.querySelector('[data-go]')?.addEventListener('click', () => go('/middag'));
  }).catch(() => {});

  // GPS-banner
  updateGeoBanner(body.querySelector('#geo'));
}

// Ukestjenestene eleven kan ha: kjøkkentjeneste og internatvask. De vises likt,
// og bare tekstene, ikonet og API-stien skiller dem. Serveren deler koden på
// samme måte (se duty.js).
const DUTY_KINDS = {
  kitchen: {
    base: '/api/dinner/kitchen-duty',
    navn: 'Kjøkkentjeneste',
    liten: 'kjøkkentjeneste',
    href: '/middag',
    neste: 'Din neste tjeneste',
    get ic() { return icon.food; },
  },
  dorm: {
    base: '/api/dorm-duty',
    navn: 'Internatvask',
    liten: 'internatvask',
    href: '/internat',
    neste: 'Din neste vaskeuke',
    get ic() { return icon.broom; },
    // Internatvasken har oppgaver med beskrivelse og signering. I nettleseren
    // finnes ingen biometri, så her signeres det med elevens eget passord –
    // serveren kontrollerer det mot passord-hashen (se routes/duty.js).
    hasTasks: true,
    // Serveren sender bare elevens egne rader, så tomme uker betyr «ikke deg»,
    // ikke «ingen satt opp». Planen viser derfor bare elevens egne uker.
    bareEgne: true,
  },
};

// Hvordan oppgaven ble kvittert ut. Biometrien skjer på elevens egen telefon, så
// teksten sier hva som faktisk skjedde – ikke mer enn signaturen holder.
// Navnet er generisk her: nettleseren vet ikke om eleven brukte ansikt eller
// finger, og «Face ID» ville uansett vært feil for en Android-telefon.
const SIGN_METHOD = {
  biometri: 'biometri (ansikt eller fingeravtrykk)',
  passord: 'passord',
  admin: 'lagt inn av administrasjonen',
};

// «25.08 kl. 18:04» fra et UTC-tidsstempel i basen.
function signaturStempel(iso) {
  if (!iso) return '';
  const d = new Date(String(iso).replace(' ', 'T') + 'Z');
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} kl. ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// «sammen med X og Y» – hvem eleven deler tjenesteuken med. Samme elev kan stå
// på flere oppgaver samme uke, så navnene må være unike.
function dutyPartners(week, meId = user.id) {
  const others = [...new Set(week.students.filter((s) => s.id !== meId).map((s) => s.fullName))];
  if (!others.length) return '';
  const list = others.length === 1 ? others[0] : `${others.slice(0, -1).join(', ')} og ${others[others.length - 1]}`;
  return ` · sammen med ${esc(list)}`;
}

// «80-gongen, KJØKKEN · 1 av 2 signert» – elevens egne oppgaver i vaskeuken.
// Tom streng for tjenester uten oppgaver (kjøkkentjeneste).
function dutyTaskSummary(week, meId = user.id) {
  const mine = week.students.filter((s) => s.id === meId && s.task);
  if (!mine.length) return '';
  const signert = mine.filter((s) => s.done).length;
  const status = signert === mine.length ? 'alt signert' : `${signert} av ${mine.length} signert`;
  return `<br>${esc(mine.map((s) => s.task.title).join(', '))} · ${status}`;
}

async function updateGeoBanner(node) {
  try {
    await getPosition();
    node.className = 'status green';
    node.textContent = 'Posisjon funnet – sjekkes når du registrerer deg';
  } catch (ex) {
    node.className = 'status red';
    node.textContent = ex.message;
  }
}

// Felles topplinje for underskjermer
function subHeader(title, back = '/') {
  const h = el(`<div class="topbar"><button data-back aria-label="Tilbake">${icon.back}</button><span>${title}</span></div>`);
  h.querySelector('[data-back]').addEventListener('click', () => go(back));
  return h;
}

// ── 1.3 Brannliste ───────────────────────────────────────────
async function renderBrannliste() {
  root.innerHTML = '';
  const screen = el(`<div class="screen fadein"><div id="body" style="flex:1;display:flex;flex-direction:column"></div></div>`);
  const body = screen.querySelector('#body');
  screen.appendChild(tabbar('brann'));
  root.appendChild(screen);
  body.appendChild(subHeader('Brannliste'));

  const status = await api('/api/firelist/status').catch(() => ({ status: null }));
  // Hjemmeboer først: statusen gjelder hver natt, og skal ikke kunne endres
  // herfra. Serveren sender også status='away' for dem, av hensyn til eldre
  // appversjoner – derfor må denne sjekken stå før den.
  if (status.homeDweller) fireHome(body);
  else if (status.status === 'present') fireConfirmed(body, status);
  else if (status.status === 'away') fireAway(body, status);
  else fireForm(body, status);

  // Internatvakt-oversikt: står nederst uansett hvilken brannliste-tilstand som vises.
  fetchLatestNightGuards().then((guards) => {
    if (!guards.length) return;
    body.appendChild(el(`<div class="pad" data-keep style="padding-top:0">${nightGuardsCardHTML(guards)}</div>`));
  }).catch(() => {});
}

// Fjerner alt som kommer etter topplinjen, UNNTATT elementer markert med
// data-keep (f.eks. internatvakt-kortet, som skal overleve tilstandsbytter).
function clearFireBody(body) { body.querySelectorAll('.topbar ~ *:not([data-keep])').forEach((n) => n.remove()); }

// Flytter bevarte elementer (data-keep) til bunnen, slik at de alltid havner
// under det ferske innholdet som nettopp ble satt inn – ikke over.
function sinkKeptNodes(body) { body.querySelectorAll('.topbar ~ [data-keep]').forEach((n) => body.appendChild(n)); }

async function fireForm(body, status) {
  clearFireBody(body);
  const content = el(`
    <div class="pad" style="flex:1;display:flex;flex-direction:column">
      <div class="h1">Meld deg til stede i kveld</div>
      <p class="sub" style="line-height:1.5;margin:10px 0 22px">Kryss av så vi vet hvem som er på skolen i natt ved brann.</p>
      <div id="geobox"></div>
      <div style="margin-top:auto;padding-bottom:24px">
        <button class="btn btn-green" id="present" style="width:100%;height:60px;font-size:18px" disabled>Jeg er til stede</button>
        <p id="hint" class="sub" style="text-align:center;margin:14px 0 12px">Sjekker posisjon…</p>
        <button class="btn btn-ghost" id="away" style="width:100%;height:52px">Jeg er ikke på skolen i natt</button>
        <div style="display:flex;justify-content:center;gap:24px;margin-top:20px;font-size:15px"><button class="linkbtn" id="plan">Planlegg fravær</button><button class="linkbtn" id="guest">Meld gjest</button></div>
      </div>
    </div>`);
  body.appendChild(content);
  sinkKeptNodes(body);
  content.querySelector('#plan').addEventListener('click', () => go('/planlegg'));
  content.querySelector('#guest').addEventListener('click', () => go('/gjest'));

  const geobox = content.querySelector('#geobox');
  const btn = content.querySelector('#present');
  const hint = content.querySelector('#hint');
  let coords = null;

  const win = status.window || { isOpen: true, state: 'open' };
  if (!win.isOpen) {
    // Utenfor vinduet: knappen er deaktivert, med nedtelling / stengt-melding.
    // Vi ber ikke om posisjon før vinduet faktisk er åpent.
    const msg = win.state === 'before' ? `Registrering åpner kl. ${win.opensAt}` : `Registreringen stengte kl. ${win.closesAt}`;
    geobox.innerHTML = `<div class="banner pill-grey">${icon.clock}<div><b>${msg}</b><br>Åpent kl. ${win.opensAt}–${win.closesAt}</div></div>`;
    btn.disabled = true;
    hint.textContent = win.state === 'before'
      ? `Du kan melde deg til stede mellom kl. ${win.opensAt} og ${win.closesAt}.`
      : 'Innsjekk for i kveld er stengt.';
  } else {
    try {
      coords = await getPosition();
      geobox.innerHTML = '<div class="status green">Posisjon funnet – bekreftes mot skolens område</div>';
      btn.disabled = false;
      hint.textContent = `Meld deg til stede før kl. ${win.closesAt}.`;
    } catch (ex) {
      geobox.innerHTML = `<div class="banner pill-red">${icon.pin}<div><b>${ex.message}</b></div></div>`;
      hint.textContent = 'Du må gi tilgang til posisjon for å melde deg til stede.';
    }
  }

  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
    try {
      const r = await api('/api/firelist/checkin', { method: 'POST', body: coords });
      fireConfirmed(body, r);
    } catch (ex) {
      btn.disabled = false; btn.textContent = 'Jeg er til stede';
      if (ex.code === 'offsite') {
        geobox.innerHTML = `<div class="banner pill-red">${icon.pin}<div><b>Du er ikke på skolens område</b><br>Kan ikke registrere herfra</div></div>`;
        btn.disabled = true;
        hint.textContent = 'Du må være innenfor skolens område for å melde deg til stede.';
      } else if (ex.code === 'closed') {
        // Vinduet lukket seg mellom lasting og trykk – deaktiver og forklar.
        btn.disabled = true;
        hint.textContent = ex.message;
      } else toast(ex.message);
    }
  });

  content.querySelector('#away').addEventListener('click', async () => {
    const ab = content.querySelector('#away'); ab.disabled = true; ab.innerHTML = '<span class="spin" style="border-top-color:var(--slate)"></span>';
    try { const r = await api('/api/firelist/away', { method: 'POST', body: { noDinner: true } }); fireAway(body, { ...r, noDinner: true }); }
    catch (ex) { ab.disabled = false; ab.textContent = 'Jeg er ikke på skolen i natt'; toast(ex.message); }
  });
}

function fireConfirmed(body, data) {
  clearFireBody(body);
  body.appendChild(el(`
    <div style="flex:1;display:flex;flex-direction:column">
      <div class="tilstand fadein">
        <div class="tegn" style="color:var(--green)">${icon.check}</div>
        <div class="h1">Du er registrert</div>
        <p>Du står på brannlisten for natt til ${formatDateLong(shiftDate(data.nightDate, 1))}.</p>
        <p>Registrert kl. ${formatTime(data.checkedAt)}. God natt, sov godt.</p>
      </div>
      <div class="pad"><button class="btn btn-ghost" id="toaway" style="width:100%;height:48px">Jeg er likevel ikke på skolen</button></div>
    </div>`));
  sinkKeptNodes(body);
  body.querySelector('#toaway').addEventListener('click', async () => {
    try { const r = await api('/api/firelist/away', { method: 'POST', body: { noDinner: true } }); fireAway(body, { ...r, noDinner: true }); } catch (ex) { toast(ex.message); }
  });
}

// Hjemmeboer: bor hjemme og sover aldri på internatet. Skjermen har ingen
// knapper i det hele tatt – både brannliste-statusen og middagen er den samme
// hver dag, og settes av internatledelsen på elevkortet.
function fireHome(body) {
  clearFireBody(body);
  body.appendChild(el(`
    <div style="flex:1;display:flex;flex-direction:column">
      <div class="tilstand fadein">
        <div class="tegn">${icon.home}</div>
        <div class="h1">Du bor hjemme</div>
        <p>Du står som <b>hjemme</b> på brannlisten og som at du <b>ikke spiser</b> på skolen, hver dag. Du trenger ikke krysse av for noe her.</p>
        <p>Skal du likevel sove på internatet eller spise middag på skolen, gi beskjed til internatleder.</p>
      </div>
    </div>`));
  sinkKeptNodes(body);
}

function fireAway(body, data) {
  clearFireBody(body);
  const title = data.scheduled ? 'Planlagt borte i natt' : 'Meldt borte i natt';
  const note = data.scheduled
    ? 'Dette er en planlagt fraværsdag. Du kan endre planen under «Planlegg fravær».'
    : 'Da vet brannvakten at du ikke er i bygget.';
  body.appendChild(el(`
    <div style="flex:1;display:flex;flex-direction:column">
      <div class="tilstand fadein">
        <div class="tegn">${icon.home}</div>
        <div class="h1">${title}</div>
        <p>Du er registrert som <b>ikke på skolen</b> natt til ${formatDateLong(shiftDate(data.nightDate, 1))}.</p>
        <p>${note}</p>
        <label style="display:flex;align-items:center;gap:12px;width:100%;margin-top:26px;padding:14px 16px;background:#fff;border:1px solid var(--line);border-radius:8px;cursor:pointer;text-align:left">
          <input type="checkbox" id="noDinner" ${data.noDinner ? 'checked' : ''} style="width:22px;height:22px;flex:0 0 auto" />
          <div><div style="font-weight:600;font-size:15px">Jeg skal heller ikke ha middag i dag</div><div class="sub" style="font-size:13px">Så slipper kjøkkenet å lage mat til deg.</div></div>
        </label>
      </div>
      <div class="pad">
        <button class="btn btn-green" id="here" style="width:100%;height:56px;font-size:18px">Jeg er likevel på skolen</button>
        <div style="display:flex;justify-content:center;gap:24px;margin-top:20px;font-size:15px"><button class="linkbtn" id="plan">Planlegg fravær</button><button class="linkbtn" id="guest">Meld gjest</button></div>
      </div>
    </div>`));
  sinkKeptNodes(body);
  body.querySelector('#here').addEventListener('click', () => fireForm(body, data));
  body.querySelector('#plan').addEventListener('click', () => go('/planlegg'));
  body.querySelector('#guest').addEventListener('click', () => go('/gjest'));
  body.querySelector('#noDinner').addEventListener('change', async (e) => {
    try { await api('/api/firelist/away', { method: 'POST', body: { noDinner: e.target.checked } }); data.noDinner = e.target.checked; }
    catch (ex) { toast(ex.message); e.target.checked = !e.target.checked; }
  });
}

// ── Ukemeny: pen dag-for-dag-visning + PDF ───────────────────
// Bygger dag-kortene fra den tolkede menyen (fra OpenAI-tolkning på serveren).
function parsedMenuHTML(menu) {
  const days = (menu?.days || []).filter((d) => d.dishes?.length || d.day);
  if (!days.length) return '';
  const dayRows = days.map((d) => `
    <div style="padding:12px 0;border-top:1px solid var(--line)">
      <div style="font-size:14px;color:var(--muted)">${esc(d.day)}</div>
      <div style="font-size:16px;margin-top:2px;line-height:1.45">${d.dishes.map(esc).join('<br>') || '<span style="color:var(--muted-2);font-weight:500">—</span>'}</div>
      ${d.note ? `<div class="sub" style="font-size:13px;margin-top:3px">${esc(d.note)}</div>` : ''}
    </div>`).join('');
  const note = menu.note ? `<div class="sub" style="font-size:13px;margin-top:10px;line-height:1.5">${esc(menu.note)}</div>` : '';
  return dayRows + note;
}

// Henter internatvakt fra siste tolkede ukeoppslag – uavhengig av hvor mange
// menyer som er lastet opp, slik at Brannliste alltid viser nyeste vaktliste.
async function fetchLatestNightGuards() {
  const d = await api('/api/menus').catch(() => ({ menus: [] }));
  for (const m of d.menus) {
    if (m.parseStatus !== 'ok') continue;
    const p = await api(`/api/menus/${m.id}/parsed`).catch(() => null);
    const guards = (p?.menu?.nightGuards || []).filter((g) => g.day || g.name);
    if (guards.length) return guards;
  }
  return [];
}

// Bygger internatvakt-kortet som vises på Brannliste-siden.
function nightGuardsCardHTML(guards) {
  const rows = guards.map((g) => `
    <div style="display:flex;gap:12px;padding:9px 0;border-top:1px solid var(--line)">
      <div style="flex:0 0 96px;font-size:15px;color:var(--muted)">${esc(g.day)}</div>
      <div style="flex:1;font-size:15px">${esc(g.name)}</div>
    </div>`).join('');
  return `<div class="card" style="border-radius:10px;margin-top:16px">
    <div class="h2" style="margin-bottom:8px">Internatvakt denne uken</div>
    ${rows}
  </div>`;
}

async function renderMenus(menusEl) {
  let d;
  try { d = await api('/api/menus'); } catch { menusEl.innerHTML = ''; return; }
  if (!d.menus.length) { menusEl.innerHTML = '<p class="sub">Ingen meny lastet opp ennå.</p>'; return; }

  menusEl.innerHTML = d.menus.map((m) => `
    <div class="card" data-menu="${m.id}" style="border-radius:10px;padding:0;margin-bottom:12px;overflow:hidden;border:1px solid var(--line)">
      <div style="display:flex;align-items:center;gap:12px;padding:14px 16px">
        <div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:600">${esc(m.title)}</div>
          <div class="sub" data-state style="font-size:13px">${m.parseStatus === 'pending' ? 'Tolker meny…' : ''}</div></div>
        ${m.hasFile ? `<button data-open="${m.id}" class="btn btn-ghost" style="height:38px;padding:0 14px;font-size:13px;flex:0 0 auto">Åpne PDF</button>` : ''}
      </div>
      <div data-days style="padding:0 16px 4px"></div>
    </div>`).join('');

  menusEl.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => window.open(`/api/menus/${b.dataset.open}/file`, '_blank')));

  // Tolkning pågår? Hent listen på nytt om litt så dagene dukker opp av seg selv.
  if (d.menus.some((m) => m.parseStatus === 'pending')) setTimeout(() => renderMenus(menusEl), 5000);

  // Hent tolket innhold for hver meny som er ferdig tolket, og fyll inn dagene.
  for (const m of d.menus) {
    if (m.parseStatus !== 'ok') continue;
    const card = menusEl.querySelector(`[data-menu="${m.id}"]`);
    api(`/api/menus/${m.id}/parsed`).then((p) => {
      if (p.status !== 'ok' || !p.menu) return;
      const html = parsedMenuHTML(p.menu);
      if (html) { card.querySelector('[data-days]').innerHTML = html; card.querySelector('[data-state]').textContent = ''; }
    }).catch(() => { /* la kortet stå med bare PDF-knappen */ });
  }
}

const planTekst = (cfg) => (cfg.bareEgne ? 'Vis dine neste uker' : 'Vis hele planen');

// Ukestjeneste: denne uken i detalj, og hele planen framover. Samme visning for
// kjøkkentjeneste (i «Middag») og internatvask (i «Internat»).
async function renderDutyPlan(node, kind) {
  const cfg = DUTY_KINDS[kind];
  const d = await api(`${cfg.base}?weeks=12`).catch(() => null);
  const weeks = d?.weeks;
  if (!weeks?.length) return;
  const now = weeks[0];

  // Klipp planen etter den siste uken noen faktisk er satt opp – tomme uker
  // midt i beholdes, så eleven ser hullene i rundgangen.
  let last = 0;
  weeks.forEach((w, i) => { if (w.students.length) last = i; });
  const upcoming = weeks.slice(1, last + 1).filter((w) => !cfg.bareEgne || w.students.length);

  // Når er eleven selv nestemann?
  const mine = upcoming.find((w) => w.students.some((s) => s.id === user.id));
  const minesNå = now.students.filter((s) => s.id === user.id);

  node.innerHTML = `
    <div class="h1" style="font-size:19px">${cfg.navn}</div>
    <div class="sub" style="font-weight:400;color:var(--muted-2);margin-top:2px">Uke ${now.isoWeek} · ${formatWeekRange(now.weekStart, now.weekEnd)}</div>
    <div class="card" style="border-radius:10px;margin-top:10px;padding:6px 0">
      ${now.students.length ? now.students.map((s, i) => `
        <div style="display:flex;align-items:center;gap:12px;padding:11px 18px;${i ? 'border-top:1px solid var(--line)' : ''}">
          <span style="flex:1;font-size:15px;font-weight:500">${esc(s.fullName)}${s.id === user.id ? ' <span class="pill pill-amber" style="margin-left:6px">Deg</span>' : ''}
            ${cfg.hasTasks && s.task ? `<span style="display:block;font-size:13px;font-weight:400;color:var(--muted-2);margin-top:2px">${esc(s.task.code)} · ${esc(s.task.title)}</span>` : ''}</span>
          ${cfg.hasTasks && s.done ? '<span class="pill pill-green">Signert</span>' : ''}
          <span style="font-size:13px;color:var(--muted-2);font-weight:400">${esc(s.className || '')}</span>
        </div>`).join('')
      : `<div style="padding:16px 18px;color:var(--muted-2);font-size:14px">${cfg.bareEgne ? `Du har ikke ${cfg.liten} denne uken.` : 'Ingen satt opp denne uken.'}</div>`}
    </div>
    ${cfg.hasTasks && minesNå.length ? `
      <div class="h1" style="font-size:16px;margin-top:20px">Dine oppgaver denne uken</div>
      <div id="mineOppgaver"></div>` : ''}
    ${mine ? `<div class="banner pill-grey" style="margin-top:10px;background:var(--tint);color:var(--plum)">${icon.clock} ${cfg.neste}: uke ${mine.isoWeek} · ${formatWeekRange(mine.weekStart, mine.weekEnd)}</div>` : ''}
    ${upcoming.length ? `
      <button class="btn btn-ghost" id="planToggle" style="width:100%;height:46px;margin-top:10px;font-size:14px">${planTekst(cfg)}</button>
      <div id="planList" style="display:none;margin-top:10px"></div>` : ''}`;

  // Oppgavekortene: hele beskrivelsen, og signering med passord. Biometri finnes
  // bare i mobilappen, så her skriver eleven under med sitt eget passord.
  if (cfg.hasTasks && minesNå.length) {
    const boks = node.querySelector('#mineOppgaver');
    const tegn = () => {
      boks.innerHTML = minesNå.map((s) => `
        <div class="card" style="border-radius:10px;padding:14px 16px;margin-top:8px;${s.done ? 'background:var(--green-bg);border-color:var(--green-bg)' : 'background:var(--amber-bg);border-color:var(--amber)'}">
          <div style="font-size:15px;font-weight:600;color:${s.done ? 'var(--green-ink,var(--green-ink))' : 'var(--amber-ink)'}">
            ${s.task ? esc(s.task.title) : 'Internatvask uten oppgave'}
            ${s.task ? `<span style="font-weight:500;opacity:.8"> · ${esc(s.task.code)}</span>` : ''}
          </div>
          ${s.task?.description ? `<div style="font-size:14px;line-height:1.55;margin-top:8px;white-space:pre-wrap;color:var(--ink,var(--ink))">${esc(s.task.description)}</div>` : ''}
          ${s.done ? `
            <div style="font-size:13px;font-weight:500;color:var(--green-ink,var(--green-ink));margin-top:10px">
              Signert ${esc(signaturStempel(s.done.at))} · ${esc(SIGN_METHOD[s.done.method] || s.done.method)}${s.done.method === 'admin' && s.done.by ? ` (${esc(s.done.by)})` : ''}
            </div>` : `
            <div style="margin-top:12px">
              <div style="font-size:13px;color:var(--amber-ink);line-height:1.5;margin-bottom:8px">
                Når jobben er gjort, signerer du med passordet ditt. Signaturen står med navnet ditt og klokkeslettet i internatets oversikt.
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <input type="password" class="field" data-pw="${s.dutyId}" placeholder="Passordet ditt" autocomplete="current-password" style="flex:1;min-width:160px;height:44px" />
                <button class="btn btn-primary" data-sign="${s.dutyId}" style="height:44px;padding:0 18px">Signer</button>
              </div>
              <div data-feil="${s.dutyId}" style="font-size:13px;font-weight:500;color:var(--red-ink);margin-top:8px;display:none"></div>
            </div>`}
        </div>`).join('');

      boks.querySelectorAll('[data-sign]').forEach((b) => b.addEventListener('click', async () => {
        const id = b.dataset.sign;
        const pw = boks.querySelector(`[data-pw="${id}"]`);
        const feil = boks.querySelector(`[data-feil="${id}"]`);
        feil.style.display = 'none';
        if (!pw.value) { feil.textContent = 'Skriv passordet ditt.'; feil.style.display = 'block'; return; }
        b.disabled = true; const gammelTekst = b.textContent; b.textContent = 'Signerer…';
        try {
          await api(`${cfg.base}/duties/${id}/sign`, { method: 'POST', body: { method: 'passord', password: pw.value } });
          renderDutyPlan(node, kind);          // hent uken på nytt, med signaturen
        } catch (ex) {
          feil.textContent = ex.message; feil.style.display = 'block';
          b.disabled = false; b.textContent = gammelTekst;
        }
      }));
    };
    tegn();
  }

  if (!upcoming.length) return;

  const listEl = node.querySelector('#planList');
  listEl.innerHTML = upcoming.map((w) => {
    const isMine = w.students.some((s) => s.id === user.id);
    const names = w.students.map((s) => esc(s.fullName)).join(', ');
    // Med oppgaver får hver elev sin egen linje, og egne linjer kan foldes ut:
    // da leser man hele oppgaven i god tid før uken begynner.
    const linjer = w.students.map((s) => {
      const min = s.id === user.id;
      const navn = `<span style="font-weight:500">${esc(s.fullName)}</span>${s.task ? `<span style="color:var(--muted-2);font-weight:400"> · ${esc(s.task.title)}</span>` : ''}`;
      if (!min || !s.task) return `<div style="font-size:14px;margin-top:3px">${navn}</div>`;
      return `
        <div style="margin-top:5px">
          <div style="font-size:14px">${navn}</div>
          <button type="button" data-les="${s.dutyId}" style="background:none;border:none;padding:0;margin-top:1px;font:inherit;font-size:13px;font-weight:500;color:var(--plum);cursor:pointer">Les oppgaven</button>
          <div data-tekst="${s.dutyId}" style="display:none;font-size:14px;line-height:1.55;white-space:pre-wrap;margin-top:6px;padding:10px 12px;background:#fff;border-radius:8px">${esc(s.task.description || 'Ingen beskrivelse er lagt inn på denne oppgaven ennå.')}</div>
        </div>`;
    }).join('');
    return `
      <div class="card" style="border-radius:8px;padding:12px 16px;margin-bottom:8px;${isMine ? 'border-color:var(--amber);background:var(--amber-bg)' : ''}">
        <div style="display:flex;align-items:baseline;gap:8px">
          <span style="font-size:14px;font-weight:600;${isMine ? 'color:var(--amber-ink)' : ''}">Uke ${w.isoWeek}</span>
          <span style="font-size:13px;color:var(--muted-2);font-weight:400">${formatWeekRange(w.weekStart, w.weekEnd)}</span>
        </div>
        ${cfg.hasTasks && w.students.length
          ? linjer
          : `<div style="font-size:14px;font-weight:400;margin-top:3px;${w.students.length ? (isMine ? 'color:var(--amber-ink)' : '') : 'color:var(--muted-2)'}">${names || 'Ingen satt opp'}</div>`}
      </div>`;
  }).join('');

  listEl.querySelectorAll('[data-les]').forEach((b) => b.addEventListener('click', () => {
    const boks = listEl.querySelector(`[data-tekst="${b.dataset.les}"]`);
    const åpen = boks.style.display === 'block';
    boks.style.display = åpen ? 'none' : 'block';
    b.textContent = åpen ? 'Les oppgaven' : 'Skjul oppgaven';
  }));

  const toggle = node.querySelector('#planToggle');
  toggle.addEventListener('click', () => {
    const open = listEl.style.display === 'block';
    listEl.style.display = open ? 'none' : 'block';
    toggle.textContent = open ? planTekst(cfg) : 'Vis mindre';
  });
}

// ── Internat ─────────────────────────────────────────────────
// Egen fane for internatvask, med samme planvisning som kjøkkentjenesten.
async function renderInternat() {
  root.innerHTML = '';
  const screen = el(`<div class="screen fadein"><div id="body" style="flex:1;overflow:auto" class="noscroll"></div></div>`);
  const body = screen.querySelector('#body');
  screen.appendChild(tabbar('internat'));
  root.appendChild(screen);

  body.innerHTML = `<div class="pad">
    <div class="h1" style="font-size:24px">Internat</div>
    <div class="sub" style="font-weight:400;color:var(--muted-2)">${formatDateLong(ymd(new Date()))}</div>
    <a href="#/internat/prikker" class="btn btn-ghost" style="width:100%;height:52px;margin-top:18px;font-size:16px;color:var(--plum);text-decoration:none">Se mine prikker</a>
    <div id="duty" style="margin-top:20px"></div>
  </div>`;

  renderDutyPlan(body.querySelector('#duty'), 'dorm');
}

// ── Mine prikker ─────────────────────────────────────────────
// Samme oversikt som «Se mine prikker» i mobilappen: summen øverst, og hver
// tildeling med hendelse, prikker, dato og begrunnelse. Hvem som ga prikken,
// sendes ikke til eleven (se server/src/demerits.js).
const prikkTall = (n) => String(Math.round(n * 2) / 2).replace('.', ',');

// SQLite-tid («2026-10-14 18:36:40», UTC) → «2026-10-14» i lokal tid.
function lokalDato(iso) {
  const d = new Date(String(iso).replace(' ', 'T') + 'Z');
  return ymd(d);
}

async function renderMinePrikker() {
  root.innerHTML = '';
  const screen = el(`<div class="screen fadein"><div id="body" style="flex:1;overflow:auto" class="noscroll"></div></div>`);
  const body = screen.querySelector('#body');
  screen.appendChild(tabbar('internat'));
  root.appendChild(screen);
  body.appendChild(subHeader('Mine prikker', '/internat'));
  const pad = el(`<div class="pad"><p class="sub">Laster …</p></div>`);
  body.appendChild(pad);

  let d;
  try { d = await api('/api/demerits/me'); }
  catch (ex) { pad.innerHTML = `<p class="sub" style="color:var(--red-ink)">${esc(ex.message)}</p>`; return; }

  const har = d.total > 0;
  pad.innerHTML = `
    <div style="font-size:44px;font-weight:600;letter-spacing:-.03em;line-height:1.1;color:${har ? 'var(--amber-ink)' : 'var(--ink)'}">${prikkTall(d.total)}</div>
    <div class="sub">${d.total === 1 ? 'prikk' : 'prikker'} totalt</div>
    ${d.items.length ? `
      <div style="font-size:17px;font-weight:600;margin:28px 0 10px">Oversikt</div>
      ${d.items.map((x) => `
        <div class="card" style="display:flex;gap:12px;align-items:flex-start;padding:14px;margin-bottom:8px;border-radius:8px">
          <span style="flex:0 0 auto;min-width:36px;height:26px;padding:0 8px;border-radius:6px;background:var(--amber-bg);color:var(--amber-ink);display:inline-flex;align-items:center;justify-content:center;font-size:14px;font-weight:600">${prikkTall(x.points)}</span>
          <div style="flex:1;min-width:0">
            <div style="font-size:16px;font-weight:500;line-height:1.35">${esc(x.categoryLabel)}</div>
            ${x.reason ? `<div style="font-size:14px;color:var(--slate);margin-top:4px;line-height:1.45;white-space:pre-wrap">${esc(x.reason)}</div>` : ''}
            ${x.category === 'tidligere' ? '' : `<div style="font-size:13px;color:var(--muted-2);font-weight:400;margin-top:6px">${formatDateLong(lokalDato(x.createdAt))} kl. ${formatTime(x.createdAt)}</div>`}
          </div>
        </div>`).join('')}`
    : '<p class="sub" style="text-align:center;margin-top:24px;font-weight:500">Du har ingen prikker.</p>'}
    <p class="sub" style="font-size:13px;margin-top:18px;line-height:1.5">Mener du at en prikk er feil? Ta det opp med internatleder.</p>`;
}

// ── Middag ───────────────────────────────────────────────────
async function renderMiddag() {
  root.innerHTML = '';
  const screen = el(`<div class="screen fadein"><div id="body" style="flex:1;overflow:auto" class="noscroll"></div></div>`);
  const body = screen.querySelector('#body');
  screen.appendChild(tabbar('middag'));
  root.appendChild(screen);
  const today = ymd(new Date());

  body.innerHTML = `<div class="pad">
    <div class="h1" style="font-size:24px">Middag</div>
    <div class="sub" style="font-weight:400;color:var(--muted-2)">${formatDateLong(today)}</div>
    <div id="dinner" style="margin-top:16px"></div>
    <div id="duty" style="margin-top:26px"></div>
    <div style="margin-top:26px">
      <div class="h1" style="font-size:19px">Ukemeny</div>
      <div id="menus" style="margin-top:10px"></div>
    </div>
  </div>`;

  const menusEl = body.querySelector('#menus');
  renderMenus(menusEl);
  renderDutyPlan(body.querySelector('#duty'), 'kitchen');

  const dinnerEl = body.querySelector('#dinner');
  async function loadDinner() {
    const s = await api('/api/dinner/status').catch(() => null);
    if (!s) { dinnerEl.innerHTML = ''; return; }
    if (s.homeDweller) {
      dinnerEl.innerHTML = `<div class="card"><div class="h2">Du spiser hjemme</div><div class="sub" style="margin-top:3px">Du er registrert som hjemmeboer, og står som at du ikke spiser på skolen. Gi beskjed til internatleder hvis det har endret seg.</div></div>`;
      return;
    }
    if (s.fromPeriod) {
      dinnerEl.innerHTML = `<div class="card"><div class="h2">Meldt av middag i dag</div><div class="sub" style="margin-top:3px">Del av et planlagt fravær. Endre det under «Brannliste → Planlegg fravær».</div></div>`;
      return;
    }
    dinnerEl.innerHTML = s.optedOut
      ? `<div class="card"><div class="h2"><span class="status red" style="font-size:inherit">Du er meldt av middag i dag</span></div><div class="sub" style="margin-top:3px">Kjøkkenet lager ikke mat til deg.</div>
          <button class="btn btn-primary" id="dinnerToggle" style="width:100%;height:48px;font-size:15px;margin-top:16px">Jeg spiser likevel middag</button></div>`
      : `<div class="card"><div class="h2"><span class="status green" style="font-size:inherit">Du får middag i dag</span></div><div class="sub" style="margin-top:3px">Meld fra hvis du ikke skal spise, så unngår vi matsvinn.</div>
          <button class="btn btn-ghost" id="dinnerToggle" style="width:100%;height:48px;font-size:15px;margin-top:16px">Jeg spiser ikke i dag</button></div>`;
    dinnerEl.querySelector('#dinnerToggle')?.addEventListener('click', async () => {
      const btn = dinnerEl.querySelector('#dinnerToggle'); btn.disabled = true;
      try {
        await api('/api/dinner/optout', { method: s.optedOut ? 'DELETE' : 'POST' });
        loadDinner();
      } catch (ex) { toast(ex.message); btn.disabled = false; }
    });
  }
  loadDinner();
}

// ── Meld gjest (sendes til admin for godkjenning) ────────────
async function renderGjest() {
  root.innerHTML = '';
  const screen = el(`<div class="screen fadein"><div id="body" style="flex:1;overflow:auto" class="noscroll"></div></div>`);
  const body = screen.querySelector('#body');
  screen.appendChild(tabbar('brann'));
  root.appendChild(screen);
  body.appendChild(subHeader('Meld gjest', '/brannliste'));

  const today = ymd(new Date());
  body.appendChild(el(`
    <div class="pad">
      <div class="h1" style="font-size:22px">Meld gjest på internatet</div>
      <p class="sub" style="line-height:1.5;margin:8px 0 12px">Send en forespørsel til administrasjonen. De tildeler internat og rom til gjesten. Én natt = velg samme dato i begge felt.</p>
      <div style="background:var(--tint);color:var(--plum);border-radius:8px;padding:12px 14px;font-size:14px;line-height:1.45;margin-bottom:10px">
        Besøket gjelder natten. Velger du <strong>19. juli</strong>, betyr det at gjesten er på internatet <strong>natt til 20. juli</strong>.
      </div>
      <div style="background:var(--amber-bg);color:var(--amber-ink);border-radius:8px;padding:12px 14px;font-size:14px;line-height:1.45;margin-bottom:18px">Du kan ikke ta imot gjesten før besøket er godkjent.</div>
      <div id="gconfirm" style="display:none;margin-bottom:14px"></div>
      <div class="card" style="border-radius:10px">
        <label class="field-label">Gjestens navn</label>
        <input class="field" id="gname" placeholder="Fullt navn" />
        <label class="field-label" style="margin-top:14px">Kommentar (valgfritt)</label>
        <input class="field" id="gnote" placeholder="F.eks. foreldre, søsken…" />
        <label class="field-label" style="margin-top:14px">Første kveld</label>
        <input class="field" type="date" id="gfrom" value="${today}" />
        <div id="gfromVist" style="font-size:13px;color:var(--muted-2);font-weight:400;margin-top:5px;min-height:17px"></div>
        <label class="field-label" style="margin-top:14px">Siste kveld</label>
        <input class="field" type="date" id="gto" value="${today}" />
        <div id="gtoVist" style="font-size:13px;color:var(--muted-2);font-weight:400;margin-top:5px;min-height:17px"></div>
        <div id="gpreview" style="display:none;margin-top:12px;font-size:14px;font-weight:500;color:var(--plum);background:var(--tint);border-radius:8px;padding:10px 12px"></div>
        <p id="gerr" style="color:var(--red-ink);font-size:14px;font-weight:500;margin:12px 0 0;display:none"></p>
        <button class="btn btn-primary" id="gadd" style="width:100%;height:52px;margin-top:16px">Send til godkjenning</button>
      </div>
      <div style="font-size:17px;font-weight:600;margin:30px 0 10px">Mine gjester</div>
      <div id="glist"><span class="pill pill-grey">Laster…</span></div>
    </div>`));

  const listEl = body.querySelector('#glist');
  async function load() {
    const d = await api('/api/firelist/guests/me').catch(() => ({ guests: [] }));
    if (!d.guests.length) { listEl.innerHTML = '<p class="sub">Ingen gjester meldt.</p>'; return; }
    listEl.innerHTML = d.guests.map((g) => {
      const badge = g.status === 'approved'
        ? '<span class="pill pill-green">Godkjent</span>'
        : '<span class="pill pill-amber">Venter på godkjenning</span>';
      const dates = formatNightRange(g.startDate, g.endDate);
      // Godkjent: vis tildelt internat + rom. Ventende: bare natten/nettene.
      const place = g.status === 'approved' && g.dorm ? `${esc(g.dorm)}${g.room ? ' · rom ' + esc(g.room) : ''} · ` : '';
      return `<div class="card" style="border-radius:8px;padding:14px 16px;margin-bottom:10px;display:flex;align-items:center;gap:12px">
        <div style="flex:1;min-width:0"><div style="font-size:15px;font-weight:500">${esc(g.guestName)}</div>${g.note ? `<div class="sub" style="font-size:13px;font-weight:500;color:var(--slate)">${esc(g.note)}</div>` : ''}<div class="sub" style="font-size:13px">${place}${dates}</div><div style="margin-top:6px">${badge}</div></div>
        <button data-del="${g.id}" style="background:none;border:none;color:var(--muted-2);padding:6px;cursor:pointer;flex:0 0 auto"><div style="width:20px;height:20px">${icon.x}</div></button>
      </div>`;
    }).join('');
    listEl.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await api(`/api/firelist/guests/me/${b.dataset.del}`, { method: 'DELETE' }); load(); }
      catch (ex) { toast(ex.message); b.disabled = false; }
    }));
  }

  // Fortløpende forhåndsvisning: eleven ser hvilke NETTER valget dekker.
  const gpreviewEl = body.querySelector('#gpreview');
  function updateGuestPreview() {
    const from = body.querySelector('#gfrom').value;
    const to = body.querySelector('#gto').value || from;
    if (!from || to < from) { gpreviewEl.style.display = 'none'; return; }
    const n = countNights(from, to);
    gpreviewEl.textContent = `${n} ${n === 1 ? 'natt' : 'netter'} · ${formatNightRange(from, to)}`;
    gpreviewEl.style.display = 'block';
  }
  body.querySelector('#gfrom').addEventListener('change', updateGuestPreview);
  body.querySelector('#gto').addEventListener('change', updateGuestPreview);
  visDatoPåNorsk(body.querySelector('#gfrom'), body.querySelector('#gfromVist'));
  visDatoPåNorsk(body.querySelector('#gto'), body.querySelector('#gtoVist'));

  const gconfirmEl = body.querySelector('#gconfirm');
  body.querySelector('#gadd').addEventListener('click', async () => {
    const gerr = body.querySelector('#gerr'); gerr.style.display = 'none';
    gconfirmEl.style.display = 'none';
    const from = body.querySelector('#gfrom').value;
    const to = body.querySelector('#gto').value || from;
    const guestName = body.querySelector('#gname').value.trim();
    const note = body.querySelector('#gnote').value.trim();
    if (!guestName) { gerr.textContent = 'Skriv inn gjestens navn.'; gerr.style.display = 'block'; return; }
    if (to < from) { gerr.textContent = 'Siste kveld kan ikke være før den første.'; gerr.style.display = 'block'; return; }
    const btn = body.querySelector('#gadd'); btn.disabled = true;
    try {
      await api('/api/firelist/guests/request', { method: 'POST', body: { guestName, note, startDate: from, endDate: to } });
      const n = countNights(from, to);
      gconfirmEl.innerHTML = `
        <div class="card" style="border-radius:8px;border-color:var(--amber);background:var(--amber-bg);padding:14px 16px">
          <div style="font-size:16px;font-weight:600;color:var(--amber-ink)">Sendt til godkjenning</div>
          <div style="font-size:14px;color:var(--amber-ink);margin-top:3px;line-height:1.45">${esc(guestName)} er meldt inn for ${n} ${n === 1 ? 'natt' : 'netter'}: ${formatNightRange(from, to)}. Du kan ikke ta imot gjesten før administrasjonen har godkjent besøket.</div>
        </div>`;
      gconfirmEl.style.display = 'block';
      body.querySelector('#gname').value = ''; body.querySelector('#gnote').value = '';
      updateGuestPreview();
      toast('Sendt til godkjenning'); load();
    } catch (ex) { gerr.textContent = ex.message; gerr.style.display = 'block'; }
    finally { btn.disabled = false; }
  });

  load();
}

// ── Planlagt fravær ──────────────────────────────────────────
async function renderPlanlegg() {
  root.innerHTML = '';
  const screen = el(`<div class="screen fadein"><div id="body" style="flex:1;overflow:auto" class="noscroll"></div></div>`);
  const body = screen.querySelector('#body');
  screen.appendChild(tabbar('brann'));
  root.appendChild(screen);
  body.appendChild(subHeader('Planlagt fravær', '/brannliste'));

  body.appendChild(el(`
    <div class="pad">
      <div class="h1" style="font-size:22px">Planlegg fravær</div>
      <p class="sub" style="line-height:1.5;margin:8px 0 12px">Meld på forhånd hvilke netter du er borte fra internatet. Én natt = velg samme dato i begge felt.</p>
      <div style="background:var(--tint);color:var(--plum);border-radius:8px;padding:12px 14px;font-size:14px;line-height:1.45;margin-bottom:18px">
        Fraværet gjelder natten. Velger du <strong>19. juli</strong>, blir du meldt borte <strong>natt til 20. juli</strong>.
      </div>
      <div id="confirm" style="display:none;margin-bottom:14px"></div>
      <div class="card" style="border-radius:10px">
        <label class="field-label">Første kveld borte</label>
        <input class="field" type="date" id="from" />
        <div id="fromVist" style="font-size:13px;color:var(--muted-2);font-weight:400;margin-top:5px;min-height:17px"></div>
        <label class="field-label" style="margin-top:14px">Siste kveld borte</label>
        <input class="field" type="date" id="to" />
        <div id="toVist" style="font-size:13px;color:var(--muted-2);font-weight:400;margin-top:5px;min-height:17px"></div>
        <div id="preview" style="display:none;margin-top:12px;font-size:14px;font-weight:500;color:var(--plum);background:var(--tint);border-radius:8px;padding:10px 12px"></div>
        <label style="display:flex;align-items:center;gap:12px;margin-top:16px;cursor:pointer">
          <input type="checkbox" id="noDinner" checked style="width:22px;height:22px;flex:0 0 auto" />
          <div style="font-size:14px;font-weight:500;color:var(--slate)">Jeg skal heller ikke ha middag i perioden</div>
        </label>
        <p id="perr" style="color:var(--red-ink);font-size:14px;font-weight:500;margin:12px 0 0;display:none"></p>
        <button class="btn btn-primary" id="add" style="width:100%;height:52px;margin-top:16px">Legg til fravær</button>
      </div>
      <div style="font-size:17px;font-weight:600;margin:30px 0 10px">Kommende fravær</div>
      <div id="list"><span class="pill pill-grey">Laster…</span></div>
    </div>`));

  const listEl = body.querySelector('#list');
  async function load() {
    const d = await api('/api/firelist/away-periods').catch(() => ({ periods: [] }));
    if (!d.periods.length) { listEl.innerHTML = '<p class="sub">Ingen planlagte fravær.</p>'; return; }
    listEl.innerHTML = d.periods.map((p) => `
      <div class="card" style="border-radius:8px;padding:14px 16px;margin-bottom:10px;display:flex;align-items:center;gap:12px">
        <div style="flex:1;min-width:0"><div style="font-size:15px;font-weight:500">${formatNightRange(p.startDate, p.endDate)}</div><div class="sub" style="font-size:13px">${countNights(p.startDate, p.endDate)} ${countNights(p.startDate, p.endDate) === 1 ? 'natt' : 'netter'}${p.noDinner ? ' · uten middag' : ''}</div></div>
        <button data-del="${p.id}" style="background:none;border:none;color:var(--muted-2);padding:6px;cursor:pointer;flex:0 0 auto"><div style="width:20px;height:20px">${icon.x}</div></button>
      </div>`).join('');
    listEl.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await api(`/api/firelist/away-period/${b.dataset.del}`, { method: 'DELETE' }); load(); }
      catch (ex) { toast(ex.message); b.disabled = false; }
    }));
  }

  // Fortløpende forhåndsvisning: eleven ser hvilke NETTER valget dekker før de
  // trykker, ikke bare hvilke datoer de har fylt inn.
  const previewEl = body.querySelector('#preview');
  function updatePreview() {
    const from = body.querySelector('#from').value;
    const to = body.querySelector('#to').value || from;
    if (!from || to < from) { previewEl.style.display = 'none'; return; }
    const n = countNights(from, to);
    previewEl.textContent = `${n} ${n === 1 ? 'natt' : 'netter'} · ${formatNightRange(from, to)}`;
    previewEl.style.display = 'block';
  }
  body.querySelector('#from').addEventListener('change', updatePreview);
  body.querySelector('#to').addEventListener('change', updatePreview);
  const visFra = visDatoPåNorsk(body.querySelector('#from'), body.querySelector('#fromVist'));
  const visTil = visDatoPåNorsk(body.querySelector('#to'), body.querySelector('#toVist'));

  const confirmEl = body.querySelector('#confirm');
  body.querySelector('#add').addEventListener('click', async () => {
    const from = body.querySelector('#from').value;
    const to = body.querySelector('#to').value || from;
    const perr = body.querySelector('#perr'); perr.style.display = 'none';
    confirmEl.style.display = 'none';
    if (!from) { perr.textContent = 'Velg minst én dato.'; perr.style.display = 'block'; return; }
    if (to < from) { perr.textContent = 'Siste kveld kan ikke være før den første.'; perr.style.display = 'block'; return; }
    const noDinner = body.querySelector('#noDinner').checked;
    const btn = body.querySelector('#add'); btn.disabled = true;
    try {
      await api('/api/firelist/away-period', { method: 'POST', body: { startDate: from, endDate: to, noDinner } });
      // Kvitteringen gjentar nøyaktig hva som ble lagret, i «natt til»-form, så
      // eleven kan se med én gang om de bommet med en dag.
      const n = countNights(from, to);
      confirmEl.innerHTML = `
        <div class="card" style="border-radius:8px;border-color:var(--green);background:var(--green-bg);padding:14px 16px">
          <div style="font-size:16px;font-weight:600;color:var(--green-ink)">Fraværet er lagret</div>
          <div style="font-size:14px;color:var(--green-ink);margin-top:3px;line-height:1.45">Du er meldt borte ${n} ${n === 1 ? 'natt' : 'netter'}: ${formatNightRange(from, to)}.${noDinner ? ' Du får ikke middag i perioden.' : ' Du får middag som vanlig.'}</div>
        </div>`;
      confirmEl.style.display = 'block';
      body.querySelector('#from').value = ''; body.querySelector('#to').value = '';
      visFra(); visTil();
      updatePreview();
      load();
    } catch (ex) { perr.textContent = ex.message; perr.style.display = 'block'; }
    finally { btn.disabled = false; }
  });

  load();
}

function ymd(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function shiftDate(dstr, days) {
  const [y, m, d] = dstr.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + days));
}

// ── 1.4 Andakt – QR-skanning ─────────────────────────────────
let qrScanner = null;
async function stopScanner() {
  if (qrScanner) { try { await qrScanner.stop(); } catch {} try { qrScanner.clear(); } catch {} qrScanner = null; }
}
window.addEventListener('hashchange', stopScanner);

async function renderAndakt() {
  await stopScanner();
  root.innerHTML = '';
  const screen = el(`<div class="screen fadein"><div id="body" style="flex:1;display:flex;flex-direction:column"></div></div>`);
  const body = screen.querySelector('#body');
  screen.appendChild(tabbar('andakt'));
  root.appendChild(screen);
  body.appendChild(subHeader('Andakt'));

  const status = await api('/api/andakt/status').catch(() => ({ registered: false }));
  if (status.andaktToday === false) {
    body.appendChild(el(`
      <div class="tilstand fadein">
        <div class="tegn" style="color:var(--muted-2)">${icon.book}</div>
        <div class="h1">Ingen andakt i dag</div>
        <p>Det er andakt på ukedager (mandag–fredag).</p>
      </div>`));
    return;
  }
  if (status.registered) return andaktResult(body, status.status, status.checkedAt, status.sessionDate);

  // QR-en er bare tilgjengelig i tidsvinduet rundt fristen som skolen har satt.
  // Utenfor vinduet viser vi
  // når registreringen åpner/stengte i stedet for kameraet.
  if (status.qrOpen === false) {
    const before = status.qrState === 'before';
    body.appendChild(el(`
      <div class="tilstand fadein">
        <div class="tegn" style="color:var(--muted-2)">${icon.clock}</div>
        <div class="h1">${before ? 'Registreringen åpner snart' : 'Andakten er over'}</div>
        <p>${before ? `Du kan registrere oppmøte på andakt fra kl. ${status.opensAt}.` : `Registreringen stengte kl. ${status.closesAt}.`}</p>
      </div>`));
    return;
  }

  const content = el(`
    <div style="flex:1;display:flex;flex-direction:column">
      <div class="pad" style="padding-bottom:8px">
        <div class="h1" style="font-size:22px">Registrer oppmøte på andakt</div>
        <p class="sub" style="margin:8px 0 0">Skann QR-koden som vises på storskjerm.</p>
      </div>
      <div style="margin:6px 22px;flex:1;min-height:280px;background:var(--plum-dark);border-radius:10px;overflow:hidden;position:relative">
        <div id="reader" style="width:100%;height:100%"></div>
        <div id="scanhint" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#d9ccd3;font-size:14px;text-align:center;padding:20px">Starter kamera…</div>
      </div>
      <div class="pad"><div id="geo" class="status">Sjekker posisjon…</div></div>
    </div>`);
  body.appendChild(content);
  updateGeoBanner(content.querySelector('#geo'));

  // Hent posisjon i forkant slik at innsending går raskt.
  let coords = null;
  getPosition().then((c) => { coords = c; }).catch(() => {});

  let handled = false;
  const onScan = async (text) => {
    if (handled) return; handled = true;
    await stopScanner();
    if (!coords) { try { coords = await getPosition(); } catch (ex) { return andaktError(body, 'offsite', ex.message); } }
    try {
      const r = await api('/api/andakt/checkin', { method: 'POST', body: { token: text, ...coords } });
      andaktResult(body, r.status, r.checkedAt, r.sessionDate);
    } catch (ex) {
      andaktError(body, ex.code || 'invalid', ex.message);
    }
  };

  try {
    qrScanner = new Html5Qrcode('reader', { verbose: false });
    content.querySelector('#scanhint').style.display = 'none';
    await qrScanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, onScan, () => {});
  } catch (ex) {
    content.querySelector('#scanhint').textContent = 'Fikk ikke tilgang til kamera. Gi appen kameratilgang og prøv igjen.';
    content.querySelector('#scanhint').style.display = 'flex';
  }
}

function centerCard(body, { farge, ic, title, text, btnLabel, onBtn }) {
  body.querySelectorAll('.topbar ~ *').forEach((n) => n.remove());
  const node = el(`
    <div style="flex:1;display:flex;flex-direction:column">
      <div class="tilstand fadein">
        <div class="tegn" style="color:${farge}">${ic}</div>
        <div class="h1">${title}</div>
        ${text}
      </div>
      <div class="pad" style="flex:0 0 auto"><button class="btn btn-primary" id="cardBtn" style="width:100%;height:56px;font-size:17px">${btnLabel}</button></div>
    </div>`);
  body.appendChild(node);
  node.querySelector('#cardBtn').addEventListener('click', onBtn);
}

function andaktResult(body, status, checkedAt, date) {
  if (status === 'late') {
    return centerCard(body, {
      farge: 'var(--amber)', ic: icon.warn,
      title: 'Registrert etter fristen',
      text: `<p>Oppmøtet ditt kl. ${formatTime(checkedAt)} er etter fristen og kan telle som fravær.</p>`,
      btnLabel: 'Ferdig', onBtn: () => go('/'),
    });
  }
  return centerCard(body, {
    farge: 'var(--green)', ic: icon.check,
    title: 'Oppmøte registrert',
    text: `<p>Andakt ${formatDateLong(date)}, kl. ${formatTime(checkedAt)}.</p>`,
    btnLabel: 'Ferdig', onBtn: () => go('/'),
  });
}

function andaktError(body, code, message) {
  const offsite = code === 'offsite';
  const expired = code === 'expired';
  const closed = code === 'closed';
  centerCard(body, {
    farge: closed ? 'var(--amber)' : 'var(--red)',
    ic: closed ? icon.clock : offsite ? icon.pin : icon.x,
    title: offsite ? 'Du er ikke på skolens område'
      : closed ? 'Registreringen er stengt'
      : expired ? 'QR-koden er ikke gyldig lenger'
      : 'Ugyldig QR-kode',
    text: `<p>${message}</p>`,
    btnLabel: closed ? 'Tilbake' : offsite ? 'Prøv igjen' : 'Skann på nytt',
    onBtn: () => renderAndakt(),
  });
}
