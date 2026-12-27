import React, { useEffect, useRef, useState } from 'react';
import { Text, View, StyleSheet, Platform, Image, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';
import { Inn, Bytt, Trykk, Noter, Sprett, Skjelett, usePuls, erRedusert, TID, UT } from './bevegelse';

// Polstring for et fullskjerms-ark (<Modal presentationStyle="pageSheet">).
// Android tegner arket edge-to-edge, så innholdet må dyttes ned fra
// statuslinjen og opp fra navigasjonslinjen. På iOS ligger arket allerede
// under statuslinjen, men går helt ned til hjem-indikatoren.
export function useSheetInsets() {
  const insets = useSafeAreaInsets();
  return { paddingTop: Platform.OS === 'android' ? insets.top : 0, paddingBottom: insets.bottom };
}

// KeyboardAvoidingView måler seg selv fra toppen av arket, ikke skjermen. På iOS
// begynner arket under statuslinjen, og uten dette tillegget havner knappene i
// bunnen bak tastaturet.
export function useSheetTastatur() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios' ? insets.top : 0;
}

// De samme figurene som på nettsiden (public/shared/api.js), som PNG: appen har
// ingen SVG-pakke, og en ny innebygd modul ville krevd ny versjon i butikkene.
// Bildene er svarte på gjennomsiktig bunn og farges med tintColor.
const IKONER = {
  home: require('../assets/icons/home.png'),
  flame: require('../assets/icons/flame.png'),
  book: require('../assets/icons/book.png'),
  food: require('../assets/icons/food.png'),
  broom: require('../assets/icons/broom.png'),
  bell: require('../assets/icons/bell.png'),
  shield: require('../assets/icons/shield.png'),
  clock: require('../assets/icons/clock.png'),
  check: require('../assets/icons/check.png'),
  x: require('../assets/icons/x.png'),
  pin: require('../assets/icons/pin.png'),
  warn: require('../assets/icons/warn.png'),
  signal: require('../assets/icons/signal.png'),
  lock: require('../assets/icons/lock.png'),
  next: require('../assets/icons/next.png'),
};

export function Icon({ name, size = 24, color = C.ink, style }) {
  return <Image source={IKONER[name]} style={[{ width: size, height: size, tintColor: color }, style]} />;
}

export function Logo({ width = 210, style }) {
  return (
    <Image source={require('../assets/logo.png')} accessibilityLabel="Kongshaug"
      style={[{ width, height: (width * 47) / 210 }, style]} />
  );
}

// Notehodet: den skrå prikken fra logoen. Merker hvilken del av appen en rad
// hører til, og hvilken fane som er åpen.
export function Note({ color = C.plum, style }) {
  return <View style={[styles.note, { backgroundColor: color }, style]} />;
}

// Sideoverskrift med linjen under, lik på alle faner.
export function Sidetopp({ tittel, under, style }) {
  return (
    <View style={[{ marginBottom: 20 }, style]}>
      <Text style={styles.sideTittel} accessibilityRole="header">{tittel}</Text>
      {under ? <Text style={styles.sideUnder}>{under}</Text> : null}
    </View>
  );
}

// Fanelinjen nederst, felles for elevappen og vaktappen. Det er ÉN note, og
// den hopper fra fane til fane i stedet for å slukkes og tennes. Den skifter
// farge på veien, siden hver del av appen har sin prikk fra logoen.
const TAB_KANT = 4;
export function TabBar({ tabs, active, onSelect, bottom = 0, badges = {} }) {
  const [bredde, setBredde] = useState(0);
  const nr = Math.max(0, tabs.findIndex((t) => t.key === active));
  const plass = useRef(new Animated.Value(nr)).current;
  const hopp = useRef(new Animated.Value(0)).current;
  const forrige = useRef(nr);

  useEffect(() => {
    if (forrige.current === nr) return;
    forrige.current = nr;
    if (erRedusert()) { plass.setValue(nr); return; }
    hopp.setValue(0);
    Animated.parallel([
      Animated.timing(plass, { toValue: nr, duration: TID.rolig, easing: UT, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(hopp, { toValue: 1, duration: 110, useNativeDriver: true }),
        Animated.spring(hopp, { toValue: 0, speed: 16, bounciness: 9, useNativeDriver: true }),
      ]),
    ]).start();
  }, [nr, plass, hopp]);

  const fane = bredde ? (bredde - TAB_KANT * 2) / tabs.length : 0;
  const midt = (i) => TAB_KANT + fane * (i + 0.5) - 5;
  return (
    <View
      style={[styles.tabbar, { paddingBottom: 6 + bottom }]}
      onLayout={(e) => setBredde(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
    >
      {fane ? (
        <Animated.View pointerEvents="none" style={[styles.tabNote, {
          transform: [
            { translateX: plass.interpolate({ inputRange: [0, tabs.length - 1], outputRange: [midt(0), midt(tabs.length - 1)] }) },
            { translateY: hopp.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) },
          ],
        }]}>
          {tabs.map((t, i) => (
            <Animated.View key={t.key} style={[StyleSheet.absoluteFill, {
              opacity: plass.interpolate({ inputRange: [i - 1, i - 0.5, i + 0.5, i + 1], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
            }]}>
              <Note color={t.farge} style={{ width: 10, height: 7 }} />
            </Animated.View>
          ))}
        </Animated.View>
      ) : null}
      {tabs.map((t) => (
        <Fane key={t.key} fane={t} på={active === t.key} antall={badges[t.key] || 0} onPress={() => onSelect(t.key)} />
      ))}
    </View>
  );
}

function Fane({ fane, på, antall, onPress }) {
  const v = useRef(new Animated.Value(på ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: på ? 1 : 0, duration: TID.vanlig, easing: UT, useNativeDriver: true }).start();
  }, [på, v]);
  return (
    <Trykk style={styles.tab} ned={0.92} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: på }}
      accessibilityLabel={antall ? `${fane.label}, ${antall} uleste` : fane.label}>
      <View>
        <Icon name={fane.icon} color={C.muted2} />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: v }]}><Icon name={fane.icon} color={C.plum} /></Animated.View>
        {antall > 0 ? (
          <Inn skala={0.4} style={styles.badge}><Text style={styles.badgeTekst}>{antall > 9 ? '9+' : antall}</Text></Inn>
        ) : null}
      </View>
      <Text numberOfLines={1} style={[styles.tabLabel, på && { color: C.plum }]}>{fane.label}</Text>
    </Trykk>
  );
}

// Statusfargen som prikk + tekst, uten flate bak.
const STATUSFARGE = { green: C.greenInk, red: C.redInk, amber: C.amberInk, grey: C.muted };
// `puls`: svaret er ikke endelig ennå, og prikken lyser svakt av og på.
export function Status({ text, tone = 'grey', size = 15, puls = false, style }) {
  const v = usePuls(700, puls);
  return (
    // Ny tekst toner inn; samme tekst står stille.
    <Bytt nøkkel={`${tone}${text}`} style={[styles.status, style]} accessibilityLiveRegion="polite">
      <Animated.View style={[styles.statusDot, {
        backgroundColor: STATUSFARGE[tone], marginTop: size * 0.45,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.25] }),
      }]} />
      <Text style={{ flexShrink: 1, color: STATUSFARGE[tone], fontSize: size, lineHeight: size * 1.4 }}>{text}</Text>
    </Bytt>
  );
}

// Helskjermsstatus (registrert, borte, stengt …): tegn, overskrift og tekst,
// venstrestilt og uten flater rundt. `feiring` er for det øyeblikket eleven
// selv nettopp registrerte seg, ikke for å se kvitteringen igjen.
export function Tilstand({ icon, color = C.plum, title, children, feiring = false, style }) {
  return (
    <View style={[{ alignSelf: 'stretch' }, style]}>
      {icon ? <Tegn icon={icon} color={color} feiring={feiring} /> : null}
      <Inn y={10} forsinkelse={90}><Text style={styles.tilstandTittel} accessibilityRole="header">{title}</Text></Inn>
      <Inn y={10} forsinkelse={150}>{children}</Inn>
    </View>
  );
}

function Tegn({ icon, color, feiring }) {
  const v = useRef(new Animated.Value(erRedusert() ? 1 : 0)).current;
  useEffect(() => {
    const a = Animated.spring(v, { toValue: 1, speed: 11, bounciness: feiring ? 14 : 6, useNativeDriver: true });
    a.start();
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={styles.tegn}>
      {feiring ? <Sprett /> : null}
      <Animated.View style={{
        opacity: v.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
      }}>
        <Icon name={icon} size={44} color={color} />
      </Animated.View>
    </View>
  );
}

// Skjelett for en hel side, mens vi ikke vet hvilken tilstand den er i. Venter
// litt før den viser seg: kommer svaret raskt, ser man den aldri.
export function SideSkjelett({ style }) {
  return (
    <Inn forsinkelse={180} style={[{ flex: 1, padding: 22, backgroundColor: C.surface }, style]}>
      <View accessible accessibilityLabel="Laster">
        <Skjelett width="72%" height={28} />
        <Skjelett width="92%" style={{ marginTop: 18 }} />
        <Skjelett width="58%" style={{ marginTop: 10 }} />
        <Skjelett height={54} style={{ marginTop: 34, borderRadius: 8 }} />
      </View>
    </Inn>
  );
}

export function Button({ title, onPress, disabled, loading, color = C.plum, textColor = '#fff', style, fontSize = 17 }) {
  // Hvit knapp er alltid den rolige varianten: tynn kant, mørk tekst.
  const hvit = color === '#fff';
  // Fargen ligger som et lag over den grå flaten, så knappen toner fram når
  // den blir klar til bruk i stedet for å skifte brått.
  const klar = useRef(new Animated.Value(disabled ? 0 : 1)).current;
  useEffect(() => {
    Animated.timing(klar, { toValue: disabled ? 0 : 1, duration: TID.vanlig, useNativeDriver: true }).start();
  }, [disabled, klar]);
  return (
    <Trykk
      onPress={onPress}
      disabled={!!(disabled || loading)}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={[
        styles.btn,
        hvit && !disabled && { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line2 },
        style,
      ]}
    >
      {hvit ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 8, backgroundColor: color, opacity: klar }]} />
      )}
      {loading ? (
        <Inn><Noter farge={disabled ? C.muted2 : textColor} size={10} /></Inn>
      ) : (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.btnText, { color: disabled ? C.muted2 : textColor, fontSize }]}
        >
          {title}
        </Text>
      )}
    </Trykk>
  );
}

export function Pill({ text, tone = 'grey' }) {
  const map = {
    green: [C.greenBg, C.greenInk],
    red: [C.redBg, C.redInk],
    amber: [C.amberBg, C.amberInk],
    grey: [C.tint, C.slate],
  };
  const [bg, fg] = map[tone] || map.grey;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontWeight: '500', fontSize: 13 }}>{text}</Text>
    </View>
  );
}

export function Card({ children, style, onPress }) {
  const inner = <View style={[styles.card, style]}>{children}</View>;
  return onPress ? <Trykk onPress={onPress} ned={0.98} accessibilityRole="button">{inner}</Trykk> : inner;
}

export function Banner({ text, tone = 'grey' }) {
  const map = {
    green: [C.greenBg, C.greenInk],
    red: [C.redBg, C.redInk],
    amber: [C.amberBg, C.amberInk],
    grey: [C.tint, C.slate],
  };
  const [bg, fg] = map[tone] || map.grey;
  return (
    <View style={[styles.banner, { backgroundColor: bg }]}>
      <Text style={{ flex: 1, color: fg, fontSize: 14.5, lineHeight: 20 }}>{text}</Text>
    </View>
  );
}

// Teksten i GPS-banneret, felles for Hjem, Brannliste og Andakt.
// Et foreløpig svar (fra siste kjente posisjon) vises grått og med «bekrefter»,
// aldri som et endelig grønt/rødt: det kan rette seg når den ferske fiksen
// lander, og da skal banneret ikke ha lovet noe det tar tilbake.
export function campusBanner(status) {
  if (!status) return { tone: 'grey', puls: true, text: 'Sjekker posisjon…' };
  if (status.error) return { tone: 'red', text: status.error };
  // Gammelt punkt, brukt fordi telefonen ikke klarte å hente et ferskt. Vi
  // viser hva det sier, men aldri som et bekreftet «GPS OK».
  if (status.stale) {
    return {
      tone: 'grey',
      text: status.ok
        ? 'Ser ut til å være ved skolen · fikk ikke ferskt GPS-signal'
        : `Ser ut til å være ${status.distance} m unna skolen · fikk ikke ferskt GPS-signal`,
    };
  }
  if (status.provisional) {
    return {
      tone: 'grey',
      puls: true,
      text: status.ok
        ? 'Du ser ut til å være ved skolen · bekrefter…'
        : `Du ser ut til å være ${status.distance} m unna skolen · bekrefter…`,
    };
  }
  if (status.ok) return { tone: 'green', text: 'Du er ved skolen' };
  return {
    tone: 'red',
    text: `Du er ikke ved skolen · ${status.distance} m unna\nDin posisjon: ${status.coords.lat.toFixed(5)}, ${status.coords.lng.toFixed(5)}`,
  };
}

const styles = StyleSheet.create({
  btn: {
    height: 54, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18,
    backgroundColor: C.tint,
  },
  btnText: { fontSize: 17, fontWeight: '500' },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  card: {
    backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 18,
  },
  banner: { flexDirection: 'row', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 8 },
  note: { width: 11, height: 8, borderRadius: 5.5, transform: [{ rotate: '-24deg' }] },
  status: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  statusDot: { width: 7, height: 7, borderRadius: 3.5 },
  tilstandTittel: { fontSize: 28, fontWeight: '600', color: C.ink, letterSpacing: -0.5, lineHeight: 34 },
  tabbar: {
    flexDirection: 'row', justifyContent: 'space-around', alignItems: 'stretch',
    backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line, paddingTop: 4, paddingHorizontal: 4,
  },
  // Fem faner må få plass på de smaleste telefonene: hver fane deler bredden
  // likt, og etiketten klippes framfor å presse naboene ut.
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingHorizontal: 2, paddingTop: 13, paddingBottom: 2 },
  tabNote: { position: 'absolute', left: 0, top: 6, width: 10, height: 7 },
  tabLabel: { fontSize: 12, fontWeight: '500', color: C.muted2 },
  sideTittel: { fontSize: 28, fontWeight: '600', color: C.ink, letterSpacing: -0.5, lineHeight: 34 },
  sideUnder: { fontSize: 15, color: C.muted, lineHeight: 22, marginTop: 2 },
  tegn: { alignSelf: 'flex-start', marginLeft: -5, marginBottom: 16 },
  badge: {
    position: 'absolute', top: -5, right: -11, minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
  },
  badgeTekst: { color: '#fff', fontSize: 11, fontWeight: '600' },
});
