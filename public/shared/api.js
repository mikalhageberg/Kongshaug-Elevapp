// Liten fetch-hjelper. Cookies (httpOnly sesjon) sendes automatisk med.
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = null;
  try { data = await res.json(); } catch { /* tomt svar */ }
  if (!res.ok) {
    const err = new Error(data?.message || data?.error || 'Noe gikk galt');
    err.status = res.status;
    err.code = data?.error;
    err.data = data;
    throw err;
  }
  return data;
}

// Hent nåværende GPS-posisjon. Returnerer { lat, lng } eller kaster.
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      return reject(new Error('Enheten støtter ikke posisjon'));
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(new Error(err.code === 1 ? 'Du må gi appen tilgang til posisjon' : 'Fikk ikke posisjon')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}

export function formatTime(iso) {
  if (!iso) return '';
  // SQLite datetime('now') er UTC uten sone -> tolk som UTC.
  const d = new Date(iso.replace(' ', 'T') + 'Z');
  return d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
}

const WEEKDAYS = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const MONTHS = ['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'];

export function formatDateLong(dstr) {
  const [y, m, d] = dstr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${WEEKDAYS[dt.getDay()]} ${d}. ${MONTHS[m - 1]} ${y}`;
}

export function formatDateShort(dstr) {
  const [y, m, d] = dstr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const wd = ['sø','ma','ti','on','to','fr','lø'][dt.getDay()];
  return `${wd}. ${d}. ${MONTHS[m - 1].slice(0, 3)}`;
}

// ── Netter ───────────────────────────────────────────────────
// Brannlisten gjelder NATTEN, og en dato står for natten som BEGYNNER den
// kvelden: 19. juli = natt til 20. juli. Elevene tenker på fraværet sitt som
// «natt til», så alt vi viser dem skrives slik – ellers er det lett å bomme
// med én dag når man velger i kalenderen.
export function formatNight(dstr) {
  const [y, m, d] = dstr.split('-').map(Number);
  const n = new Date(y, m - 1, d + 1);
  return `natt til ${WEEKDAYS[n.getDay()]} ${n.getDate()}. ${MONTHS[n.getMonth()]}`;
}

export function formatNightShort(dstr) {
  const [y, m, d] = dstr.split('-').map(Number);
  const n = new Date(y, m - 1, d + 1);
  return `natt til ${n.getDate()}. ${MONTHS[n.getMonth()]}`;
}

// Én natt: «natt til mandag 20. juli». Flere: «natt til 20. – natt til 22. juli».
export function formatNightRange(startStr, endStr) {
  if (!endStr || startStr === endStr) return formatNight(startStr);
  return `${formatNightShort(startStr)} – ${formatNightShort(endStr)}`;
}

// Antall netter i en periode (inklusiv begge ender).
export function countNights(startStr, endStr) {
  if (!endStr || startStr === endStr) return 1;
  const [y1, m1, d1] = startStr.split('-').map(Number);
  const [y2, m2, d2] = endStr.split('-').map(Number);
  const ms = new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1);
  return Math.round(ms / 86400000) + 1;
}

// Datointervallet for en uke, så kort som mulig uten å bli tvetydig:
// «20.–26. juli» · «29. juni – 5. juli» · «29. desember 2025 – 4. januar 2026»
export function formatWeekRange(startStr, endStr) {
  const [y1, m1, d1] = startStr.split('-').map(Number);
  const [y2, m2, d2] = endStr.split('-').map(Number);
  if (y1 !== y2) return `${d1}. ${MONTHS[m1 - 1]} ${y1} – ${d2}. ${MONTHS[m2 - 1]} ${y2}`;
  if (m1 !== m2) return `${d1}. ${MONTHS[m1 - 1]} – ${d2}. ${MONTHS[m2 - 1]}`;
  return `${d1}.–${d2}. ${MONTHS[m1 - 1]}`;
}

// <input type="date"> tegnes av nettleseren i MASKINENS lokalitet, ikke sidens.
// Står maskinen på engelsk, viser feltet 08/21/2026 uansett hva siden ber om –
// det kan ikke overstyres fra CSS eller HTML. Datoen skrives derfor ut på norsk
// i et eget element ved siden av, så det aldri er tvil om hvilken dag som er
// valgt. Feltet beholder den innebygde datovelgeren.
// Returnerer oppdateringsfunksjonen: settes feltets verdi fra kode, fyrer
// verken «input» eller «change», og teksten må oppdateres eksplisitt.
export function visDatoPåNorsk(input, output) {
  if (!input || !output) return () => {};
  const oppdater = () => { output.textContent = input.value ? formatDateLong(input.value) : ''; };
  input.addEventListener('input', oppdater);
  input.addEventListener('change', oppdater);
  oppdater();
  return oppdater;
}

// Ikonene, tegnet i samme strek hele veien. Mobilappen bruker de samme
// figurene som PNG-er (mobile/assets/icons) – endres en her, må den eksporteres
// på nytt dit.
const SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">';
export const icon = {
  home: `${SVG}<path d="M4 10.5 12 4l8 6.5"/><path d="M6 9v10.5h12V9"/></svg>`,
  flame: `${SVG}<path d="M12 3c.6 3.4 5.5 5.6 5.5 10.6a5.5 5.5 0 0 1-11 0c0-2 .9-3.4 2-4.6.3 1.5 1 2.3 1.9 2.7C10 8.8 10.3 5.6 12 3Z"/></svg>`,
  book: `${SVG}<path d="M12 6.5C10.3 5.2 7.5 4.5 4 4.5v13.5c3.5 0 6.3.7 8 2 1.7-1.3 4.5-2 8-2V4.5c-3.5 0-6.3.7-8 2Z"/><path d="M12 6.5V20"/></svg>`,
  clock: `${SVG}<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`,
  check: `${SVG}<path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`,
  x: `${SVG}<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/></svg>`,
  pin: `${SVG}<path d="M12 21s6.5-6.1 6.5-11.3A6.5 6.5 0 0 0 5.5 9.7C5.5 14.9 12 21 12 21Z"/><circle cx="12" cy="9.7" r="2.3"/></svg>`,
  warn: `${SVG}<circle cx="12" cy="12" r="8.5"/><path d="M12 7.8v5"/><path d="M12 16h.01"/></svg>`,
  back: `${SVG}<path d="m14.5 6-6 6 6 6"/></svg>`,
  next: `${SVG}<path d="m9.5 6 6 6-6 6"/></svg>`,
  food: `${SVG}<path d="M5 3v5a2.5 2.5 0 0 0 5 0V3"/><path d="M7.5 3v18"/><path d="M17 21V3c-2.2 1.2-3 3.7-3 7v3h3"/></svg>`,
  broom: `${SVG}<path d="M19.5 4.5 13 11"/><path d="m10 8.5 5.5 5.5L9 20.5 3.5 15Z"/><path d="m6.75 11.75 5.5 5.5"/></svg>`,
  lock: `${SVG}<rect x="5" y="10.5" width="14" height="9.5" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>`,
};
