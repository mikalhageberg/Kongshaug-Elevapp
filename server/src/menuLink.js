// Kortlevd lenke til én meny-PDF.
//
// Appen åpner PDF-en i telefonens nettleser, som ikke er logget inn. Lenken
// havner i nettleserhistorikken, så den skal aldri inneholde sesjonstokenet –
// det kan vare i opptil ett år. I stedet signeres menyens id og en utløpstid,
// etter samme mønster som fireLink.js. Lenken gir bare denne ene PDF-en.

import crypto from 'node:crypto';
import { config } from './config.js';

// Lang nok til at en treg telefon rekker å åpne den.
export const MENU_LINK_TTL_SECONDS = 5 * 60;

function sign(id, exp) {
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`menyfil|${id}|${exp}`)
    .digest('base64url');
}

export function menuFilePath(id, now = Date.now()) {
  const exp = Math.floor(now / 1000) + MENU_LINK_TTL_SECONDS;
  return `/api/menus/${id}/file?${new URLSearchParams({ exp: String(exp), sig: sign(id, exp) })}`;
}

export function verifyMenuLink(id, exp, sig, now = Date.now()) {
  if (!id || !exp || !sig) return false;
  const utløp = Number(exp);
  if (!Number.isFinite(utløp) || utløp * 1000 < now) return false;
  const forventet = Buffer.from(sign(id, utløp));
  const gitt = Buffer.from(String(sig));
  return forventet.length === gitt.length && crypto.timingSafeEqual(forventet, gitt);
}
