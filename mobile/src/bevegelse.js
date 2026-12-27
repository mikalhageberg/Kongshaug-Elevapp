// Bevegelsene i appen, samlet på ett sted så alt beveger seg likt.
//
// Bygget på Animated fra React Native, ikke Reanimated: den pakken er en
// innebygd modul, og ville krevd ny versjon i butikkene. Slik når endringene
// de installerte appene med en vanlig oppdatering.
//
// Tre regler:
//  - Innhold kommer inn med en kort toning og noen få punkts forflytning.
//  - Det man trykker på, gir etter med en fjær.
//  - Har telefonen «Reduser bevegelse» på, står bare toningen igjen.

import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { C } from './theme';

export const TID = { rask: 140, vanlig: 240, rolig: 360 };
export const UT = Easing.bezier(0.22, 1, 0.36, 1); // bråkt av start, rolig landing

// Leses når en bevegelse starter, så den trenger ikke være React-tilstand.
let redusert = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { redusert = v; }).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { redusert = v; });
export const erRedusert = () => redusert;

// Toner innholdet inn når det monteres. Bytt `key` for å spille på nytt.
// `av` viser det med én gang (data vi alt hadde, skal ikke danse inn igjen).
export function Inn({ children, x = 0, y = 0, skala = 1, forsinkelse = 0, tid = TID.vanlig, av = false, style, ...rest }) {
  const v = useRef(new Animated.Value(av ? 1 : 0)).current;
  // Startpunktet låses ved montering: en ny opptegning midt i skal ikke flytte det.
  const fra = useRef(redusert ? { x: 0, y: 0, skala: 1 } : { x, y, skala }).current;
  useEffect(() => {
    if (av) return undefined;
    const a = Animated.timing(v, {
      toValue: 1, duration: tid, delay: redusert ? 0 : forsinkelse, easing: UT, useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      {...rest}
      style={[style, {
        opacity: v,
        transform: [
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [fra.x, 0] }) },
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [fra.y, 0] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [fra.skala, 1] }) },
        ],
      }]}
    >
      {children}
    </Animated.View>
  );
}

// Bytter innhold når `indeks` endres. Det nye glir inn fra den siden det ligger
// på: høyere indeks kommer fra høyre.
export function Overgang({ indeks, avstand = 18, children, style }) {
  const forrige = useRef(indeks);
  const retning = Math.sign(indeks - forrige.current);
  useEffect(() => { forrige.current = indeks; }, [indeks]);
  return <Inn key={indeks} x={retning * avstand} av={retning === 0} style={style}>{children}</Inn>;
}

// Toner over når `nøkkel` endres, men ikke første gang: da kommer innholdet inn
// sammen med skjermen det står på, og to toninger oppå hverandre blir treg.
export function Bytt({ nøkkel, ...rest }) {
  const montert = useRef(false);
  useEffect(() => { montert.current = true; }, []);
  return <Inn key={nøkkel} av={!montert.current} {...rest} />;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Trykkbar flate som gir etter under fingeren.
export function Trykk({ children, style, ned = 0.97, disabled, ...rest }) {
  const s = useRef(new Animated.Value(1)).current;
  const til = (toValue) => Animated.spring(s, {
    toValue, useNativeDriver: true, speed: toValue === 1 ? 18 : 50, bounciness: toValue === 1 ? 7 : 0,
  }).start();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      onPressIn={() => til(redusert ? 1 : ned)}
      onPressOut={() => til(1)}
      style={[style, { transform: [{ scale: s }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

// Åpner og lukker en del av siden i høyden, så det under glir i stedet for å
// hoppe. Innholdet blir stående til lukkingen er ferdig, også når det som
// styrte det, alt er borte (en kvittering som nettopp ble nullet).
export function Utvid({ åpen, children, style }) {
  const v = useRef(new Animated.Value(åpen ? 1 : 0)).current;
  const [høyde, setHøyde] = useState(0);
  const [fase, setFase] = useState(åpen ? 'ute' : 'lukket'); // lukket | flytter | ute
  const sist = useRef(children);
  if (åpen) sist.current = children;

  // Selve åpningen venter til innholdet er målt.
  useEffect(() => {
    if (åpen && fase === 'lukket') setFase('flytter');
    if (!åpen && fase === 'ute') setFase('flytter');
  }, [åpen, fase]);

  useEffect(() => {
    if (fase !== 'flytter' || (åpen && !høyde)) return undefined;
    const a = Animated.timing(v, {
      // Høyde kan ikke kjøres av den innebygde driveren.
      toValue: åpen ? 1 : 0, duration: redusert ? 0 : TID.vanlig, easing: UT, useNativeDriver: false,
    });
    a.start(({ finished }) => { if (finished) setFase(åpen ? 'ute' : 'lukket'); });
    return () => a.stop();
  }, [fase, åpen, høyde, v]);

  if (fase === 'lukket') return null;
  const flytter = fase === 'flytter';
  return (
    <Animated.View
      pointerEvents={åpen ? 'auto' : 'none'}
      style={flytter ? {
        overflow: 'hidden', opacity: v,
        height: v.interpolate({ inputRange: [0, 1], outputRange: [0, høyde] }),
      } : null}
    >
      <View
        onLayout={(e) => setHøyde(e.nativeEvent.layout.height)}
        style={[style, flytter && { position: 'absolute', left: 0, right: 0, top: 0 }]}
      >
        {åpen ? children : sist.current}
      </View>
    </Animated.View>
  );
}

// Går i løkke mens komponenten står, 0 → 1 → 0.
export function usePuls(tid = 900, på = true) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!på || redusert) { v.setValue(0); return undefined; }
    const ledd = (toValue) => Animated.timing(v, {
      toValue, duration: tid, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
    });
    const a = Animated.loop(Animated.sequence([ledd(1), ledd(0)]));
    a.start();
    return () => a.stop();
  }, [på, tid, v]);
  return v;
}

// Plassholder med samme mål som teksten som kommer.
export function Skjelett({ width = '100%', height = 15, farge = C.line, style }) {
  const v = usePuls(800);
  return (
    <Animated.View
      accessible={false}
      style={[{
        width, height, borderRadius: 5, backgroundColor: farge,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }),
      }, style]}
    />
  );
}

// Lasteindikatoren: de fire prikkene fra logoen hopper etter tur, som noter.
const PRIKKER = [C.dotCoral, C.dotBlue, C.dotGreen, C.dotYellow];
export function Noter({ farge, size = 11, style }) {
  const v = useRef(PRIKKER.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    // Uten bevegelse toner prikkene i stedet for å hoppe (se under).
    const hopp = (x, i) => Animated.sequence([
      Animated.delay(i * 110),
      Animated.timing(x, { toValue: 1, duration: 230, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(x, { toValue: 0, duration: 230, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.delay((PRIKKER.length - i) * 110),
    ]);
    const a = Animated.loop(Animated.parallel(v.map(hopp)));
    a.start();
    return () => a.stop();
  }, [v]);
  return (
    <View style={[styles.noter, { gap: size * 0.55 }, style]} accessibilityRole="progressbar" accessibilityLabel="Laster">
      {v.map((x, i) => (
        <Animated.View
          key={i}
          style={{
            width: size, height: size * 0.73, borderRadius: size / 2, backgroundColor: farge || PRIKKER[i],
            opacity: redusert ? x.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) : 1,
            transform: [
              { translateY: x.interpolate({ inputRange: [0, 1], outputRange: [0, redusert ? 0 : -size * 0.8] }) },
              { rotate: '-24deg' },
            ],
          }}
        />
      ))}
    </View>
  );
}

// Prikkene spretter ut fra et tegn og forsvinner. Bare for det øyeblikket
// eleven faktisk har registrert seg – ikke hver gang kvitteringen vises.
const VEIER = [[-34, -26], [36, -32], [44, 14], [-28, 26]];
export function Sprett({ style }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (redusert) return undefined;
    const a = Animated.timing(v, { toValue: 1, duration: 760, delay: 170, easing: UT, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v]);
  return (
    <View pointerEvents="none" style={[styles.sprett, style]}>
      {VEIER.map(([x, y], i) => (
        <Animated.View
          key={i}
          style={[styles.sprettPrikk, {
            backgroundColor: PRIKKER[i],
            opacity: v.interpolate({ inputRange: [0, 0.08, 0.6, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
              { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) },
              { rotate: '-24deg' },
            ],
          }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  noter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  sprett: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  sprettPrikk: { position: 'absolute', width: 11, height: 8, borderRadius: 5.5 },
});
