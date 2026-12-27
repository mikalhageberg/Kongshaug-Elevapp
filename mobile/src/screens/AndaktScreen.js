import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api, resolveCampusStatus, getFreshPosition } from '../api';
import { C, formatTime, formatDateLong } from '../theme';
import { Button, campusBanner, Status, Tilstand, Sidetopp, SideSkjelett } from '../ui';
import { Inn, Noter, usePuls } from '../bevegelse';

export default function AndaktScreen({ user, goTo }) {
  // status: loading | scanning | result
  const [status, setStatus] = useState('loading');
  const [result, setResult] = useState(null); // { kind:'present'|'late'|'error', ... }
  const [permission, requestPermission] = useCameraPermissions();
  const [geoText, setGeoText] = useState(campusBanner(null));
  const [win, setWin] = useState(null); // tidsvindu for QR (åpner/stengte kl. …)
  const [bypassBusy, setBypassBusy] = useState(false);
  const scannedRef = useRef(false);
  // Koden er lest, og vi venter på posisjon og server. Uten et tegn på det så
  // skjermen ut som om den fortsatt lette, og elevene holdt telefonen oppe.
  const [registrerer, setRegistrerer] = useState(false);
  const [nettopp, setNettopp] = useState(false);

  // Kun App/Play Store-reviewer-kontoen (serveren bestemmer dette, ikke appen).
  // En reviewer har ingen storskjerm å skanne QR fra, så uten dette ville de
  // stått fast på kameraskjermen og aldri fått testet funksjonen.
  const canSkipQr = !!user?.appReviewBypass;

  const cancelGeo = useRef(null);
  useEffect(() => () => cancelGeo.current?.(), []);

  useEffect(() => {
    (async () => {
      const s = await api('/api/andakt/status').catch(() => ({ registered: false }));
      if (s.andaktToday === false) { setStatus('noandakt'); return; }
      if (s.registered) {
        setResult({ kind: s.status, checkedAt: s.checkedAt, date: s.sessionDate });
        setStatus('result');
        return;
      }
      // QR-en er bare tilgjengelig i tidsvinduet rundt fristen. Reviewer-kontoen har
      // ingen storskjerm og får gå videre til kameraet uansett.
      if (s.qrOpen === false && !canSkipQr) { setWin(s); setStatus('closed'); return; }
      if (!permission?.granted) await requestPermission();
      // Kun til visning. Koordinaten som registreres hentes fersk ved skanning.
      cancelGeo.current = resolveCampusStatus((st) => setGeoText(campusBanner(st)));
      setStatus('scanning');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onScan({ data }) {
    if (scannedRef.current) return;
    scannedRef.current = true;
    setRegistrerer(true);
    // Fersk posisjon i det QR-en skannes. QR-koden er gyldig i et halvt minutt
    // til, så det er tid nok – og da er det eleven som står her nå som
    // registreres, ikke der telefonen var da kameraet ble åpnet.
    let coords;
    try {
      coords = await getFreshPosition();
    } catch (ex) {
      setResult({ kind: 'error', code: 'nogps', message: ex.message });
      setStatus('result');
      return;
    }
    try {
      const r = await api('/api/andakt/checkin', {
        method: 'POST',
        body: { token: data, ...coords },
      });
      setNettopp(true);
      setResult({ kind: r.status, checkedAt: r.checkedAt, date: r.sessionDate });
    } catch (ex) {
      setResult({ kind: 'error', code: ex.code, message: ex.message });
    }
    setStatus('result');
  }

  // Registrer uten å skanne QR. Serveren godtar dette KUN for reviewer-kontoen
  // – for alle andre svarer den med "ugyldig QR-kode", som er riktig.
  async function registerWithoutQr() {
    setBypassBusy(true);
    try {
      const coords = await getFreshPosition().catch(() => ({}));
      const r = await api('/api/andakt/checkin', {
        method: 'POST',
        body: { token: 'app-review', ...coords },
      });
      setNettopp(true);
      setResult({ kind: r.status, checkedAt: r.checkedAt, date: r.sessionDate });
    } catch (ex) {
      setResult({ kind: 'error', code: ex.code, message: ex.message });
    }
    setBypassBusy(false);
    setStatus('result');
  }

  function scanAgain() {
    scannedRef.current = false;
    setRegistrerer(false);
    setResult(null);
    setStatus('scanning');
  }

  if (status === 'loading') {
    return <SideSkjelett key="laster" />;
  }

  if (status === 'noandakt') {
    return (
      <View style={styles.center}>
        <Tilstand icon="book" color={C.muted2} title="Ingen andakt i dag">
          <Text style={styles.sub}>Det er andakt på ukedager (mandag–fredag).</Text>
        </Tilstand>
      </View>
    );
  }

  if (status === 'closed') {
    const before = win?.qrState === 'before';
    return (
      <View style={styles.center}>
        <Tilstand icon="clock" color={C.muted2} title={before ? 'Registreringen åpner snart' : 'Andakten er over'}>
          <Text style={styles.sub}>
            {before ? `Du kan registrere oppmøte på andakt fra kl. ${win.opensAt}.` : `Registreringen stengte kl. ${win.closesAt}.`}
          </Text>
        </Tilstand>
      </View>
    );
  }

  if (status === 'result') {
    return <ResultView result={result} onAgain={scanAgain} onHjem={() => goTo?.('home')} feiring={nettopp} />;
  }

  // scanning
  return (
    <Inn key="skann" style={styles.wrap}>
      <Sidetopp tittel="Registrer oppmøte" under="Skann QR-koden som vises på storskjerm." style={{ marginBottom: 14 }} />

      <View style={styles.scanBox}>
        {permission?.granted ? (
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={onScan}
          />
        ) : (
          <View style={styles.center}>
            <Text style={{ color: '#d9ccd3', textAlign: 'center', padding: 20 }}>
              Appen trenger tilgang til kamera for å skanne QR-koden.
            </Text>
            <Button title="Gi kameratilgang" onPress={requestPermission} style={{ marginTop: 12 }} />
          </View>
        )}
        <Siktet leter={!!permission?.granted && !registrerer} />
        {registrerer ? (
          <Inn style={styles.registrerer} accessibilityLiveRegion="polite">
            <Noter farge="#fff" size={15} />
            <Text style={styles.registrererTekst}>Registrerer oppmøtet ditt</Text>
          </Inn>
        ) : null}
      </View>

      <Status {...geoText} size={14} />

      {canSkipQr ? (
        <>
          <View style={{ height: 10 }} />
          <Button title="Registrer oppmøte uten QR (testkonto)" onPress={registerWithoutQr}
            loading={bypassBusy} color="#fff" textColor={C.plum} fontSize={15}
            style={{ height: 48, borderWidth: 1, borderColor: C.line2 }} />
        </>
      ) : null}
    </Inn>
  );
}

// Hjørnene rundt søkefeltet trekker seg svakt sammen og ut mens kameraet leter.
function Siktet({ leter }) {
  const v = usePuls(1100, leter);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, {
      transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.955] }) }],
    }]}>
      <View style={styles.frameTL} /><View style={styles.frameTR} />
      <View style={styles.frameBL} /><View style={styles.frameBR} />
    </Animated.View>
  );
}

function ResultView({ result, onAgain, onHjem, feiring }) {
  if (result.kind === 'present' || result.kind === 'late') {
    const late = result.kind === 'late';
    return (
      <View style={styles.center}>
        <Tilstand feiring={feiring && !late} icon={late ? 'warn' : 'check'} color={late ? C.amber : C.green}
          title={late ? 'Registrert etter fristen' : 'Oppmøte registrert'}>
          <Text style={styles.sub}>
            {late
              ? `Oppmøtet ditt kl. ${formatTime(result.checkedAt)} er etter fristen og kan telle som fravær.`
              : `Andakt ${formatDateLong(result.date)}, kl. ${formatTime(result.checkedAt)}.`}
          </Text>
        </Tilstand>
        <View style={{ height: 24 }} />
        <Button title="Ferdig" onPress={onHjem} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }

  // error
  const offsite = result.code === 'offsite';
  const expired = result.code === 'expired';
  const closed = result.code === 'closed';
  const nogps = result.code === 'nogps';
  const nett = result.code === 'network';
  return (
    <View style={styles.center}>
      <Tilstand
        icon={closed ? 'clock' : nett ? 'signal' : offsite || nogps ? 'pin' : 'x'}
        color={closed ? C.amber : C.red}
        title={offsite ? 'Du er ikke på skolens område'
          : nett ? 'Fikk ikke kontakt med serveren'
            : nogps ? 'Fikk ikke posisjonen din'
              : closed ? 'Registreringen er stengt'
                : expired ? 'QR-koden er ikke gyldig lenger'
                  : 'Ugyldig QR-kode'}>
        <Text style={styles.sub}>{result.message}</Text>
      </Tilstand>
      <View style={{ height: 24 }} />
      <Button title={closed ? 'Tilbake' : offsite || nogps || nett ? 'Prøv igjen' : 'Skann på nytt'} onPress={closed ? onHjem : onAgain} style={{ alignSelf: 'stretch' }} />
    </View>
  );
}

const FR = { position: 'absolute', width: 34, height: 34, borderColor: '#fff' };
const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 22, backgroundColor: C.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22, backgroundColor: C.surface },
  registrerer: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(36,1,22,0.86)', alignItems: 'center', justifyContent: 'center', gap: 22 },
  registrererTekst: { fontSize: 17, fontWeight: '500', color: '#fff' },
  scanBox: { flex: 1, backgroundColor: C.plumDark, borderRadius: 10, overflow: 'hidden', marginBottom: 16, position: 'relative' },
  frameTL: { ...FR, top: 20, left: 20, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 },
  frameTR: { ...FR, top: 20, right: 20, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 },
  frameBL: { ...FR, bottom: 20, left: 20, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 },
  frameBR: { ...FR, bottom: 20, right: 20, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 },
  sub: { fontSize: 16, color: C.muted, lineHeight: 24, marginTop: 10 },
});
