import React, { useState, useEffect, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Alert, AppState } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { api, loadToken, setToken, refreshCampus } from './src/api';
import { loadCachedCampus } from './src/campus';
import { registerForPushNotifications, unregisterPushToken } from './src/push';
import { C } from './src/theme';
import { TabBar, Button, Tilstand } from './src/ui';
import { Inn, Overgang } from './src/bevegelse';
import Oppstart from './src/Oppstart';
import { useTilbake } from './src/tilbake';
import LockScreen from './src/screens/LockScreen';
import LoginScreen from './src/screens/LoginScreen';
import ChangePasswordScreen from './src/screens/ChangePasswordScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import BrannlisteScreen from './src/screens/BrannlisteScreen';
import AndaktScreen from './src/screens/AndaktScreen';
import MiddagScreen from './src/screens/MiddagScreen';
import InternatScreen from './src/screens/InternatScreen';
import AdminApp from './src/AdminApp';

const TABS = [
  { key: 'home', label: 'Hjem', icon: 'home', farge: C.plum },
  { key: 'brann', label: 'Brannliste', icon: 'flame', farge: C.dotCoral },
  { key: 'andakt', label: 'Andakt', icon: 'book', farge: C.dotBlue },
  { key: 'middag', label: 'Middag', icon: 'food', farge: C.dotYellow },
  { key: 'internat', label: 'Internat', icon: 'broom', farge: C.dotGreen },
];

// Sesjonen varer i ett år, så appen låses i stedet bak Face ID / telefonkode.
// Vi låser ikke hvis man var borte under et minutt: appen går selv i bakgrunnen
// når den åpner meny-PDF-er og kamera til QR-skanning, og da ville en streng
// lås gitt Face ID-spørsmål midt i helt vanlig bruk.
const LOCK_GRACE_MS = 60 * 1000;

// SafeAreaProvider må ligge ytterst, slik at useSafeAreaInsets() virker.
export default function App() {
  return (
    <SafeAreaProvider>
      <AppInner />
    </SafeAreaProvider>
  );
}

function AppInner() {
  // Faktiske høyder på systemets statuslinje (topp) og navigasjonslinje (bunn).
  // Android tegner edge-to-edge, så uten dette havner tab-baren under
  // navigasjonslinjen. Gjelder både gest-navigasjon og de tre knappene.
  const insets = useSafeAreaInsets();
  const [booting, setBooting] = useState(true);
  // Oppstartsanimasjonen spilles én gang, når appen åpnes fra bunnen av.
  const [intro, setIntro] = useState(true);
  // Innlogget, men serveren svarte ikke ved oppstart: { nett, melding } | null
  const [utenSvar, setUtenSvar] = useState(null);
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState('home');
  const [locked, setLocked] = useState(false);
  const [byttBusy, setByttBusy] = useState(false);
  const leftAt = useRef(null);
  // Første låseskjerm overtar logoen fra oppstarten. Senere låsinger gjør ikke det.
  const fraOppstart = useRef(true);

  async function startOpp() {
    setBooting(true);
    setUtenSvar(null);
    // Kan ikke tokenet leses, er det innloggingen som gjelder.
    const token = await loadToken().catch(() => null);
    await loadCachedCampus(); // skolens område fra forrige økt – før noe vises
    if (token) {
      try {
        const d = await api('/api/auth/me');
        // Både elever og administratorer bruker appen nå. Låsen gjelder begge:
        // for administratoren er brannlisten hele skolens elevliste, og
        // telefonens egen lås er det eneste som står foran den.
        setUser(d.user);
        setLocked(true);
        registerForPushNotifications();
      } catch (ex) {
        // Bare 401 betyr at økten er over. Alt annet – uten nett, eller en
        // server som er nede – sier ingenting om innloggingen, og da skal ikke
        // eleven bes om passordet.
        if (ex.status !== 401) setUtenSvar({ nett: ex.code === 'network', melding: ex.message });
      }
    }
    setBooting(false);
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { startOpp(); }, []);

  // Tilbake går til Hjem før den forlater appen. Vaktappen har sin egen.
  useTilbake(!!user && user.role !== 'admin' && !locked && !user.mustChangePassword && tab !== 'home',
    () => setTab('home'));

  // Skolens område hentes én gang per innlogging og caches lokalt, slik at
  // posisjonssjekken kan regnes ut på telefonen (se src/campus.js).
  useEffect(() => { if (user?.role === 'student') refreshCampus(); }, [user]);

  // Lås igjen når appen har vært i bakgrunnen en stund.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        leftAt.current = Date.now();
      } else if (state === 'active') {
        const away = leftAt.current ? Date.now() - leftAt.current : 0;
        if (user && away > LOCK_GRACE_MS) setLocked(true);
        leftAt.current = null;
      }
    });
    return () => sub.remove();
  }, [user]);

  // Bytt mellom elevapp og vaktapp. Serveren utsteder et nytt token med den
  // andre rollen, og godtar det bare fra reviewer-kontoen (se /review-mode i
  // routes/auth.js) – appen kan altså ikke gi seg selv adminrollen ved å
  // kalle dette.
  async function byttModus(mode) {
    if (byttBusy) return;
    setByttBusy(true);
    try {
      const d = await api('/api/auth/review-mode', { method: 'POST', body: { mode } });
      await setToken(d.token);
      setTab('home');
      setUser(d.user);
    } catch (ex) {
      Alert.alert('Kunne ikke bytte modus', ex.message);
    } finally {
      setByttBusy(false);
    }
  }

  async function logout() {
    await unregisterPushToken();
    await setToken(null);
    fraOppstart.current = false;
    setUser(null);
    setLocked(false);
    setTab('home');
  }

  if (booting || intro) {
    return <Oppstart spill={intro} klar={!booting} tonUt={!user} onFerdig={() => setIntro(false)} />;
  }

  // Skjermer uten tab-bar: hold innholdet klar av både statuslinje og
  // navigasjonslinje.
  const screenPad = { paddingTop: insets.top, paddingBottom: insets.bottom };

  if (utenSvar) {
    return (
      <View style={[styles.safe, screenPad]}>
        <ExpoStatusBar style="dark" />
        <View style={[styles.center, { padding: 22 }]}>
          <Tilstand icon="signal" color={C.red}
            title={utenSvar.nett ? 'Fikk ikke kontakt med serveren' : 'Noe gikk galt på serveren'}>
            <Text style={styles.utenSvar}>
              {utenSvar.nett ? utenSvar.melding : 'Vent litt, og prøv igjen.'} Du er fortsatt logget inn.
            </Text>
          </Tilstand>
          <View style={{ height: 24 }} />
          <Button title="Prøv igjen" onPress={startOpp} style={{ alignSelf: 'stretch' }} />
        </View>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={[styles.safe, screenPad]}>
        <ExpoStatusBar style="dark" />
        <Inn key="login" style={{ flex: 1 }}><LoginScreen onLoggedIn={(u) => { fraOppstart.current = false; setUser(u); }} /></Inn>
      </View>
    );
  }

  // Innlogget, men appen er låst: ingenting av innholdet skal vises før
  // Face ID / kode er godkjent.
  if (locked) {
    return (
      <View style={[styles.safe, screenPad]}>
        <ExpoStatusBar style="dark" />
        <LockScreen
          fraOppstart={fraOppstart.current ? insets : null}
          onUnlocked={() => { fraOppstart.current = false; setLocked(false); }}
          onLogout={logout}
        />
      </View>
    );
  }

  if (user.mustChangePassword) {
    return (
      <View style={[styles.safe, screenPad]}>
        <ExpoStatusBar style="dark" />
        <Inn key="passord" style={{ flex: 1 }}>
          <ChangePasswordScreen onDone={() => setUser({ ...user, mustChangePassword: false })} />
        </Inn>
      </View>
    );
  }

  // Vises kun for reviewer-kontoen, i begge modusene.
  const modusvelger = user.appReviewBypass ? (
    <ReviewModeBar mode={user.role} onVelg={byttModus} busy={byttBusy} />
  ) : null;

  // Administratoren får sin egen, mye smalere app: brannlisten og vakten.
  if (user.role === 'admin') {
    return (
      <View style={[styles.safe, { paddingTop: insets.top }]}>
        <ExpoStatusBar style="dark" />
        {modusvelger}
        <Inn key="vakt" style={{ flex: 1 }}><AdminApp user={user} onLogout={logout} insets={insets} /></Inn>
      </View>
    );
  }

  return (
    // Kun topp-padding her: tab-baren håndterer bunnen selv, så dens hvite
    // flate strekker seg helt ned bak navigasjonslinjen.
    <View style={[styles.safe, { paddingTop: insets.top }]}>
      <ExpoStatusBar style="dark" />
      {modusvelger}
      <Inn key="elev" style={{ flex: 1 }}>
      <Overgang indeks={TABS.findIndex((t) => t.key === tab)} style={{ flex: 1 }}>
        {tab === 'home' && <DashboardScreen user={user} onLogout={logout} goTo={setTab} />}
        {tab === 'brann' && <BrannlisteScreen user={user} />}
        {tab === 'andakt' && <AndaktScreen user={user} goTo={setTab} />}
        {tab === 'middag' && <MiddagScreen user={user} />}
        {tab === 'internat' && <InternatScreen user={user} />}
      </Overgang>

      <TabBar tabs={TABS} active={tab} onSelect={setTab} bottom={insets.bottom} />
      </Inn>
    </View>
  );
}

// Velgeren mellom elevapp og vaktapp. Appen er to apper i én, og en reviewer
// hos Apple eller Google har én testkonto – uten denne raden ville halve appen
// framstått som en funksjon vi hadde skjult for dem.
//
// Serveren bestemmer om den vises (user.appReviewBypass), ikke appen. For alle
// ekte elever og ansatte finnes den ikke.
function ReviewModeBar({ mode, onVelg, busy }) {
  return (
    <View style={styles.reviewBar}>
      <Text style={styles.reviewLabel}>App Review</Text>
      {[['student', 'Elev'], ['admin', 'Admin']].map(([key, label]) => {
        const active = mode === key;
        return (
          <Pressable
            key={key}
            disabled={busy || active}
            onPress={() => onVelg(key)}
            style={[styles.reviewKnapp, active && styles.reviewKnappAktiv]}
          >
            <Text style={[styles.reviewKnappTekst, active && styles.reviewKnappTekstAktiv]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
      {busy ? <ActivityIndicator color="#fff" size="small" style={{ marginLeft: 2 }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.surface,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  utenSvar: { fontSize: 16, color: C.muted, lineHeight: 24, marginTop: 10 },
  reviewBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: C.plumDark, paddingHorizontal: 14, paddingVertical: 8,
  },
  reviewLabel: { flex: 1, color: '#d9ccd3', fontSize: 12, fontWeight: '500', letterSpacing: 0.3 },
  reviewKnapp: {
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8,
    borderWidth: 1, borderColor: '#7a5169',
  },
  reviewKnappAktiv: { backgroundColor: '#fff', borderColor: '#fff' },
  reviewKnappTekst: { color: '#d9ccd3', fontSize: 13, fontWeight: '500' },
  reviewKnappTekstAktiv: { color: C.plumDark },
});
