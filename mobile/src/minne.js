// Korttidsminne for det fanene viste sist. Skjermene monteres på nytt ved hvert
// fanebytte, og uten dette blinket hver av dem innom «Laster…» hver gang.
// Skjermene henter alltid ferskt i tillegg – dette er bare det som vises imens.
//
// Status på brannlisten må aldri vises gammel etter at eleven har endret noe.
// Derfor tømmes alt ved hver endring som sendes (se api.js) og ved inn- og
// utlogging, og svar på spørsmål stilt FØR tømmingen tas ikke vare på.

const MAKS_MS = 5 * 60 * 1000;
let lager = new Map();
let runde = 0;

export function glemAlt() {
  lager = new Map();
  runde += 1;
}

export const nåværendeRunde = () => runde;

// `fraRunde` er nåværendeRunde() lest før spørsmålet ble sendt.
export function husk(nøkkel, verdi, fraRunde) {
  if (fraRunde !== runde || verdi == null) return;
  lager.set(nøkkel, { verdi, ved: Date.now() });
}

export function hentHusket(nøkkel) {
  const x = lager.get(nøkkel);
  return x && Date.now() - x.ved < MAKS_MS ? x.verdi : null;
}
