import React from 'react';
import { Text, View, Pressable, ActivityIndicator, StyleSheet, Platform, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';

// Polstring for et fullskjerms-ark (<Modal presentationStyle="pageSheet">).
// Android tegner arket edge-to-edge, så innholdet må dyttes ned fra
// statuslinjen og opp fra navigasjonslinjen. På iOS ligger arket allerede
// under statuslinjen, men går helt ned til hjem-indikatoren.
export function useSheetInsets() {
  const insets = useSafeAreaInsets();
  return { paddingTop: Platform.OS === 'android' ? insets.top : 0, paddingBottom: insets.bottom };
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

// Fanelinjen nederst, felles for elevappen og vaktappen.
export function TabBar({ tabs, active, onSelect, bottom = 0, badges = {} }) {
  return (
    <View style={[styles.tabbar, { paddingBottom: 6 + bottom }]}>
      {tabs.map((t) => {
        const på = active === t.key;
        const antall = badges[t.key] || 0;
        return (
          <Pressable key={t.key} style={styles.tab} onPress={() => onSelect(t.key)}
            accessibilityRole="tab" accessibilityState={{ selected: på }}>
            {på ? <Note color={t.farge} style={styles.tabNote} /> : null}
            <View>
              <Icon name={t.icon} color={på ? C.plum : C.muted2} />
              {antall > 0 ? (
                <View style={styles.badge}><Text style={styles.badgeTekst}>{antall > 9 ? '9+' : antall}</Text></View>
              ) : null}
            </View>
            <Text numberOfLines={1} style={[styles.tabLabel, på && { color: C.plum, fontWeight: '600' }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Statusfargen som prikk + tekst, uten flate bak.
const STATUSFARGE = { green: C.greenInk, red: C.redInk, amber: C.amberInk, grey: C.muted };
export function Status({ text, tone = 'grey', size = 15, style }) {
  return (
    <View style={[styles.status, style]}>
      <View style={[styles.statusDot, { backgroundColor: STATUSFARGE[tone], marginTop: size * 0.45 }]} />
      <Text style={{ flexShrink: 1, color: STATUSFARGE[tone], fontSize: size, lineHeight: size * 1.4 }}>{text}</Text>
    </View>
  );
}

// Helskjermsstatus (registrert, borte, stengt …): tegn, overskrift og tekst,
// venstrestilt og uten flater rundt.
export function Tilstand({ icon, color = C.plum, title, children, style }) {
  return (
    <View style={[{ alignSelf: 'stretch' }, style]}>
      {icon ? <Icon name={icon} size={44} color={color} style={{ marginLeft: -5, marginBottom: 16 }} /> : null}
      <Text style={styles.tilstandTittel}>{title}</Text>
      {children}
    </View>
  );
}

export function Button({ title, onPress, disabled, loading, color = C.plum, textColor = '#fff', style, fontSize = 17 }) {
  return (
    <Pressable
      onPress={disabled || loading ? undefined : onPress}
      style={[
        styles.btn,
        { backgroundColor: color },
        // Hvit knapp er alltid den rolige varianten: tynn kant, mørk tekst.
        color === '#fff' && { borderWidth: 1, borderColor: C.line2 },
        disabled && { backgroundColor: C.tint, borderWidth: 0 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.btnText, { color: disabled ? C.muted2 : textColor, fontSize }]}
        >
          {title}
        </Text>
      )}
    </Pressable>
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
  return onPress ? <Pressable onPress={onPress}>{inner}</Pressable> : inner;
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
  if (!status) return { tone: 'grey', text: 'Sjekker posisjon…' };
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
  tabNote: { position: 'absolute', top: 2, width: 10, height: 7 },
  tabLabel: { fontSize: 12, color: C.muted2 },
  badge: {
    position: 'absolute', top: -5, right: -11, minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
  },
  badgeTekst: { color: '#fff', fontSize: 11, fontWeight: '600' },
});
