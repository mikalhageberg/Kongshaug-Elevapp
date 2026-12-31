// Oppstarten: de fem prikkene i logoen slås an på rad, hopper hver til sin
// plass, og bokstavene reiser seg etter dem fra venstre mot høyre.
//
// Delene i assets/oppstart er logo@3x.png klippet i bokstaver og prikker. Alle
// har logoens fulle mål og legges oppå hverandre, så sluttbildet er nøyaktig
// det samme som <Logo>, og neste skjerm kan ta over uten at noe rykker.
//
// Alt følger én klokke (0 → SLUTT ms) på den innebygde driveren, så bevegelsen
// ikke hakker mens JS henter innloggingen. Den driveren kan ikke easing i
// interpolate, og derfor regnes hver bane ut som punkter på forhånd.

import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { C } from './theme';
import { Inn, Noter, TID, UT } from './bevegelse';

export const OPPSTART_BREDDE = 230;
const S = OPPSTART_BREDDE / 630; // fra piksler i logo@3x til punkter
const HØYDE = 141 * S;
const GRUNNLINJE = 86;

// Prikkene: sentrum i logoen, i piksler. Rekkefølgen er leserekkefølgen, så
// banene ikke krysser hverandre. Den blå går først: den skal nederst, og ville
// ellers landet tvers gjennom den over.
const PRIKKER = [
  { bilde: require('../assets/oppstart/prikk2.png'), x: 10, y: 33.5 },
  { bilde: require('../assets/oppstart/prikk1.png'), x: 10, y: 8 },
  { bilde: require('../assets/oppstart/prikk3.png'), x: 285.5, y: 14 },
  { bilde: require('../assets/oppstart/prikk4.png'), x: 446.5, y: 36 },
  { bilde: require('../assets/oppstart/prikk5.png'), x: 618, y: 14 },
];

const HOPP = 230; // når den første prikken letter
const HOPP_TID = 400;
const landing = (i) => HOPP + i * 60 + HOPP_TID;

// Bokstavene. `strek` vokser opp fra grunnlinjen, resten løftes på plass.
// `svar` er prikken som lander på bokstaven og får den til å gi etter.
const BOKSTAVER = [
  { bilde: require('../assets/oppstart/k1.png'), strek: true },
  { bilde: require('../assets/oppstart/k2.png'), strek: true },
  { bilde: require('../assets/oppstart/k3.png') },
  { bilde: require('../assets/oppstart/o.png') },
  { bilde: require('../assets/oppstart/n.png') },
  { bilde: require('../assets/oppstart/g1.png'), svar: 2 },
  { bilde: require('../assets/oppstart/s.png') },
  { bilde: require('../assets/oppstart/h.png') },
  { bilde: require('../assets/oppstart/a.png'), svar: 3 },
  { bilde: require('../assets/oppstart/u.png') },
  { bilde: require('../assets/oppstart/g2.png'), svar: 4 },
];
const ANTALL_BILDER = PRIKKER.length + BOKSTAVER.length;

const SLUTT = 1080;

// Fremdrift 0–1 for et ledd som begynner på `fra` og varer i `tid`.
const ledd = (ms, fra, tid) => Math.min(1, Math.max(0, (ms - fra) / tid));
const bue = (p) => 4 * p * (1 - p); // 0 → 1 → 0
const mykt = Easing.inOut(Easing.quad);
const spretten = Easing.out(Easing.back(1.8));

// Gjør en funksjon av tiden om til en interpolasjon.
function bane(klokke, fra, til, f) {
  const n = Math.ceil((til - fra) / 20);
  const inputRange = Array.from({ length: n + 1 }, (_, i) => fra + ((til - fra) * i) / n);
  return klokke.interpolate({ inputRange, outputRange: inputRange.map(f), extrapolate: 'clamp' });
}

function prikkStil(klokke, { x, y }, i) {
  const letter = HOPP + i * 60;
  const lander = landing(i);
  const dx = (315 + (i - 2) * 38 - x) * S; // plassen på rad midt i logoen
  const dy = (52 - y) * S;
  const slag = (ms) => bue(ledd(ms, lander - 10, 130)); // klemmes i landingen
  const størrelse = (ms) => spretten(ledd(ms, i * 30, 190)) * (1.6 - 0.6 * mykt(ledd(ms, letter, HOPP_TID)));
  return {
    transformOrigin: [x * S, y * S, 0],
    transform: [
      { translateX: bane(klokke, letter, lander, (ms) => dx * (1 - mykt(ledd(ms, letter, HOPP_TID)))) },
      { translateY: bane(klokke, letter, lander, (ms) => {
        const p = ledd(ms, letter, HOPP_TID);
        return dy * (1 - p) - 26 * bue(p);
      }) },
      { scaleX: bane(klokke, 0, SLUTT, (ms) => størrelse(ms) * (1 + 0.18 * slag(ms))) },
      { scaleY: bane(klokke, 0, SLUTT, (ms) => størrelse(ms) * (1 - 0.25 * slag(ms))) },
    ],
  };
}

function bokstavStil(klokke, { strek, svar }, i) {
  const fra = HOPP + i * 40;
  const tid = 340;
  const opacity = bane(klokke, fra, fra + 120, (ms) => ledd(ms, fra, 120));
  if (strek) {
    return {
      opacity,
      transformOrigin: [0, GRUNNLINJE * S, 0],
      transform: [{ scaleY: bane(klokke, fra, fra + tid, (ms) => UT(ledd(ms, fra, tid))) }],
    };
  }
  return {
    opacity,
    transform: [{ translateY: bane(klokke, fra, SLUTT, (ms) => (
      16 * (1 - UT(ledd(ms, fra, tid)))
      + (svar === undefined ? 0 : 2.5 * bue(ledd(ms, landing(svar) - 10, 180)))
    )) }],
  };
}

// `spill`: spill animasjonen (ellers står logoen ferdig, som når eleven prøver
//          igjen uten nett).
// `klar`:  oppstarten er ferdig. `onFerdig` kalles når både den og animasjonen
//          er det, så en rask telefon ikke klipper den av midt i.
// `tonUt`: neste skjerm har ikke logoen på samme sted, så den tones bort først.
export default function Oppstart({ spill, klar, tonUt, onFerdig }) {
  const klokke = useRef(new Animated.Value(spill ? 0 : SLUTT)).current;
  const synlig = useRef(new Animated.Value(1)).current;
  const [spilt, setSpilt] = useState(!spill);
  const lastet = useRef(0);
  const start = useRef(() => {});
  const stiler = useRef(null);
  if (!stiler.current) {
    stiler.current = {
      bokstaver: BOKSTAVER.map((b, i) => bokstavStil(klokke, b, i)),
      prikker: PRIKKER.map((p, i) => prikkStil(klokke, p, i)),
    };
  }

  useEffect(() => {
    if (!spill) return undefined;
    let iGang = false;
    let borte = false;
    let a;
    start.current = async () => {
      if (iGang) return;
      iGang = true;
      // Spørres her og ikke via erRedusert(): svaret rekker ikke alltid frem
      // før det aller første bildet i appen.
      const redusert = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      if (borte) return;
      if (redusert) {
        synlig.setValue(0);
        klokke.setValue(SLUTT);
        a = Animated.timing(synlig, { toValue: 1, duration: TID.vanlig, easing: UT, useNativeDriver: true });
      } else {
        a = Animated.timing(klokke, { toValue: SLUTT, duration: SLUTT, easing: Easing.linear, useNativeDriver: true });
      }
      a.start(() => { if (!borte) setSpilt(true); });
    };
    // Vent på bildene, men aldri lenge: et bilde som ikke lastes, skal ikke
    // stenge eleven ute av appen.
    const nød = setTimeout(() => start.current(), 400);
    return () => { borte = true; clearTimeout(nød); a?.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!spill || !spilt || !klar) return undefined;
    if (!tonUt) { onFerdig(); return undefined; }
    let borte = false;
    const a = Animated.timing(synlig, { toValue: 0, duration: TID.rask, easing: Easing.linear, useNativeDriver: true });
    a.start(() => { if (!borte) onFerdig(); });
    return () => { borte = true; a.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spilt, klar]);

  const bildeLastet = () => {
    lastet.current += 1;
    if (lastet.current === ANTALL_BILDER) start.current();
  };
  const del = (d, i, stil) => (
    <Animated.Image key={i} source={d.bilde} fadeDuration={0} onLoadEnd={bildeLastet} style={[styles.del, stil]} />
  );

  return (
    <View style={styles.flate}>
      <Animated.View style={[styles.logo, { opacity: synlig }]}
        accessible accessibilityRole="image" accessibilityLabel="Kongshaug">
        {BOKSTAVER.map((b, i) => del(b, `b${i}`, stiler.current.bokstaver[i]))}
        {PRIKKER.map((p, i) => del(p, `p${i}`, stiler.current.prikker[i]))}
      </Animated.View>
      {/* Kommer først når oppstarten faktisk tar tid. */}
      {spilt && !klar ? (
        <View style={styles.noter} pointerEvents="none"><Inn forsinkelse={400}><Noter /></Inn></View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flate: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  logo: { width: OPPSTART_BREDDE, height: HØYDE },
  del: { position: 'absolute', left: 0, top: 0, width: OPPSTART_BREDDE, height: HØYDE },
  noter: { position: 'absolute', left: 0, right: 0, top: '50%', marginTop: HØYDE / 2 + 34 },
});
