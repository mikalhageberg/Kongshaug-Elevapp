import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, Switch, ScrollView, Alert } from 'react-native';
import { api, resolveCampusStatus, getFreshPosition } from '../api';
import { C, formatTime, formatDateLong, formatNight, shiftDate } from '../theme';
import { Button, Banner, Card, Status, Tilstand, Sidetopp, SideSkjelett, campusBanner } from '../ui';
import { Inn, Utvid } from '../bevegelse';
import PlanleggModal from './PlanleggModal';
import GjestModal from './GjestModal';

// Henter internatvakt fra siste tolkede ukeoppslag (uansett hvor mange menyer
// som finnes), slik at Brannliste alltid viser nyeste vaktliste.
async function fetchLatestNightGuards() {
  const d = await api('/api/menus').catch(() => ({ menus: [] }));
  for (const m of d.menus || []) {
    if (m.parseStatus !== 'ok') continue;
    const p = await api(`/api/menus/${m.id}/parsed`).catch(() => null);
    const guards = (p?.menu?.nightGuards || []).filter((g) => g.day || g.name);
    if (guards.length) return guards;
  }
  return [];
}

function NightGuardsCard({ guards }) {
  return (
    <Utvid åpen={guards.length > 0}>
    <Card style={styles.guardCard}>
      <Text style={styles.guardHeader}>Internatvakt denne uken</Text>
      {guards.map((g, i) => (
        <View key={i} style={[styles.guardRow, i === 0 && { borderTopWidth: 0 }]}>
          <Text style={styles.guardDay}>{g.day}</Text>
          <Text style={styles.guardName}>{g.name}</Text>
        </View>
      ))}
    </Card>
    </Utvid>
  );
}

export default function BrannlisteScreen({ user }) {
  // henter = vi vet ikke ennå om eleven alt er registrert. loading = vi vet at
  // skjemaet skal vises, og sjekker posisjonen.
  const [state, setState] = useState('henter'); // henter | loading | ready | blocked | closed | done | away
  const [nettopp, setNettopp] = useState(false); // registrert nå, ikke tidligere i kveld
  const [guestOpen, setGuestOpen] = useState(false);
  const [geo, setGeo] = useState(null); // { ok, distance, coords, provisional } | { error }
  const [info, setInfo] = useState(null); // { checkedAt, nightDate }
  const [scheduled, setScheduled] = useState(false);
  const [msg, setMsg] = useState('Sjekker posisjon…');
  const [win, setWin] = useState(null); // { isOpen, state, opensAt, closesAt, nightEndsAt }
  // Satt når en registrering nå ville gjelde natten som begynte i går kveld –
  // altså fram til lista ruller over om formiddagen. Se markAway.
  const [tail, setTail] = useState(null); // { nightDate, nightEndsAt } | null
  const [busy, setBusy] = useState(false);
  const [awayBusy, setAwayBusy] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [noDinner, setNoDinner] = useState(true);
  const [nightGuards, setNightGuards] = useState([]);

  useEffect(() => { fetchLatestNightGuards().then(setNightGuards).catch(() => {}); }, []);

  const cancelGeo = useRef(null);
  useEffect(() => () => cancelGeo.current?.(), []);

  // Hva som står under knappen når posisjonen er OK. Etter fristen (sen
  // innsjekk) skal det si «fristen var», ikke «meld deg før» – den fristen er
  // passert, og eleven skal vite at hun likevel kommer på lista.
  function klarMelding(w) {
    if (!w) return 'Gjelder natten som kommer.';
    if (w.lateArrival?.isOpen) return `Vakten vet at du kommer ca. kl. ${w.lateArrival.expectedAt}. Du kan registrere deg til kl. ${w.lateArrival.until}.`;
    if (w.state === 'late') return `Fristen var kl. ${w.closesAt}. Du kan fortsatt registrere deg til kl. ${w.lateUntil}.`;
    return w.closesAt ? `Meld deg til stede før kl. ${w.closesAt}.` : 'Gjelder natten som kommer.';
  }

  function loadPosition(w) {
    const klar = klarMelding(w);
    setState('loading');
    setGeo(null);
    setMsg('Sjekker posisjon…');
    cancelGeo.current?.();
    cancelGeo.current = resolveCampusStatus((s) => {
      setGeo(s);
      // Mangler tilgangen, holdes knappen åpen: det er trykket som får telefonen
      // til å spørre på nytt. Uten godkjenning stopper innsjekken der.
      if (s.error) { setState(s.code === 'tilgang' ? 'ready' : 'blocked'); setMsg(s.error); return; }
      if (s.ok) {
        setState('ready');
        setMsg(klar);
        return;
      }
      // Et foreløpig svar kan rette seg når den ferske fiksen lander – vent.
      if (s.provisional) return;
      // Et gammelt punkt vet vi ikke om stemmer. Å låse skjermen på det ville
      // stengt ute en elev som faktisk står på skolen, så vi lar knappen være
      // åpen: innsjekken henter fersk posisjon selv, og serveren avgjør.
      if (s.stale) {
        setState('ready');
        setMsg('Fikk ikke ferskt GPS-signal. Prøv å melde deg til stede – posisjonen sjekkes når du trykker.');
        return;
      }
      setState('blocked');
      setMsg('Du må være innenfor skolens område for å melde deg til stede.');
    });
  }

  const refresh = useCallback(async () => {
    const status = await api('/api/firelist/status').catch(() => ({ status: null }));
    const w = status.window || { isOpen: true, state: 'open' };
    setWin(w);
    setTail(status.appliesToLastNight ? { nightDate: status.nightDate, nightEndsAt: w.nightEndsAt } : null);
    if (status.status === 'present') { setInfo({ checkedAt: status.checkedAt, nightDate: status.nightDate }); setScheduled(false); setState('done'); return; }
    if (status.status === 'away') { setInfo({ nightDate: status.nightDate }); setScheduled(!!status.scheduled); setNoDinner(!!status.noDinner); setState('away'); return; }
    // Utenfor vinduet: ikke be om posisjon – vis nedtelling / stengt.
    if (!w.isOpen) { setState('closed'); return; }
    loadPosition(w);
  }, []);

  // Gå til innsjekk (fra «likevel på skolen»): respekter vinduet.
  function goToCheckin() {
    if (win && !win.isOpen) { setState('closed'); return; }
    loadPosition(win);
  }

  useEffect(() => { refresh(); }, [refresh]);

  async function submit() {
    setBusy(true);
    setMsg('Bekrefter posisjonen din…');
    try {
      // Fersk posisjon i det knappen trykkes – ikke den skjermen viste da den
      // ble åpnet. Det er denne koordinaten som havner på brannlisten.
      const coords = await getFreshPosition();
      const r = await api('/api/firelist/checkin', { method: 'POST', body: coords });
      setInfo({ checkedAt: r.checkedAt, nightDate: r.nightDate }); setNettopp(true); setState('done');
      setBusy(false);
    } catch (ex) {
      if (ex.code === 'offsite') { setState('blocked'); setMsg('Du må være innenfor skolens område for å melde deg til stede.'); }
      else if (ex.code === 'closed') { setBusy(false); refresh(); return; } // vinduet lukket seg – re-synk
      else setMsg(ex.message);
      setBusy(false);
    }
  }

  // «Ikke på skolen i natt» før lista har rullet over om formiddagen gjelder
  // natten som begynte i går kveld – ikke den som kommer. Kl. 09 mener eleven
  // nesten alltid den som kommer, og ville blitt stående borte for en natt som
  // er over, mens hun i kveld sto som ikke gjort rede for. Derfor spør vi, og
  // peker til planlagt fravær. Men vi sperrer ikke: den som krysset seg til
  // stede kl. 21 og drar kl. 02 skal kunne rette nettopp denne natten – det er
  // den rettelsen brannlisten er til for.
  function markAway() {
    if (!tail) return doMarkAway();
    Alert.alert(
      `Gjelder ${formatNight(tail.nightDate)}`,
      `Før kl. ${tail.nightEndsAt} gjelder «ikke på skolen» natten som begynte i går kveld – ikke natten som kommer.\n\n`
      + `Skal du være borte i natt? Legg det inn som planlagt fravær, eller vent til kl. ${tail.nightEndsAt}.`,
      [
        { text: 'Planlegg fravær', onPress: () => setPlanOpen(true) },
        { text: 'Ja, natten som gikk', style: 'destructive', onPress: doMarkAway },
        { text: 'Avbryt', style: 'cancel' },
      ],
    );
  }

  async function doMarkAway() {
    setAwayBusy(true);
    try {
      const r = await api('/api/firelist/away', { method: 'POST', body: { noDinner: true } });
      setInfo({ nightDate: r.nightDate }); setScheduled(false); setNoDinner(true); setState('away');
    } catch (ex) { setMsg(ex.message); }
    finally { setAwayBusy(false); }
  }

  async function setNoDinnerFlag(value) {
    setNoDinner(value);
    try { await api('/api/firelist/away', { method: 'POST', body: { noDinner: value } }); }
    catch { setNoDinner(!value); }
  }

  const planModal = (
    <>
      <PlanleggModal visible={planOpen} onClose={() => { setPlanOpen(false); refresh(); }} />
      <GjestModal visible={guestOpen} onClose={() => setGuestOpen(false)} user={user} />
    </>
  );
  const planButton = (
    <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
      <Button title="Planlegg fravær" color="#fff" textColor={C.plum} fontSize={15}
        onPress={() => setPlanOpen(true)} style={{ height: 46, flex: 1 }} />
      <Button title="Meld gjest" color="#fff" textColor={C.plum} fontSize={15}
        onPress={() => setGuestOpen(true)} style={{ height: 46, flex: 1 }} />
    </View>
  );

  // Hver tilstand får sin egen key, så skiftet mellom dem toner over.
  if (state === 'henter') return <SideSkjelett key="henter" />;

  // Bekreftet til stede
  if (state === 'done') {
    return (
      <Inn key="done" style={{ flex: 1 }}>
      <ScrollView style={styles.scrollBg} contentContainerStyle={styles.center}>
        {planModal}
        <Tilstand icon="check" color={C.green} title="Du er registrert" feiring={nettopp}>
          <Text style={styles.doneSub}>Du står på brannlisten for natt til {info ? formatDateLong(shiftDate(info.nightDate, 1)) : ''}.</Text>
          <Text style={styles.doneSub}>Registrert kl. {formatTime(info?.checkedAt)}. God natt, sov godt.</Text>
        </Tilstand>
        <View style={{ height: 30 }} />
        <Button title="Jeg er likevel ikke på skolen" color="#fff" textColor={C.slate} loading={awayBusy}
          onPress={markAway} style={{ alignSelf: 'stretch', borderWidth: 1, borderColor: C.line2, height: 48 }} />
        <NightGuardsCard guards={nightGuards} />
      </ScrollView>
      </Inn>
    );
  }

  // Meldt / planlagt borte
  if (state === 'away') {
    return (
      <Inn key="away" style={{ flex: 1 }}>
      <ScrollView style={styles.scrollBg} contentContainerStyle={styles.center}>
        {planModal}
        <Tilstand icon="home" title={scheduled ? 'Planlagt borte i natt' : 'Meldt borte i natt'}>
          <Text style={styles.doneSub}>Du er registrert som ikke på skolen natt til {info ? formatDateLong(shiftDate(info.nightDate, 1)) : ''}.</Text>
          <Text style={styles.doneSub}>
            {scheduled ? 'Dette er en planlagt fraværsdag.' : 'Da vet brannvakten at du ikke er i bygget.'}
          </Text>
        </Tilstand>
        <View style={{ height: 26 }} />
        <View style={styles.dinnerRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '600', fontSize: 15, color: C.ink }}>Jeg skal heller ikke ha middag i dag</Text>
            <Text style={{ fontSize: 13, color: C.muted }}>Så slipper kjøkkenet å lage mat til deg.</Text>
          </View>
          <Switch value={noDinner} onValueChange={setNoDinnerFlag} trackColor={{ true: C.plum }} />
        </View>
        <View style={{ height: 16 }} />
        <Button title="Jeg er likevel på skolen" color={C.green} onPress={goToCheckin} style={{ alignSelf: 'stretch', height: 56 }} />
        <View style={{ height: 10 }} />
        {planButton}
        <NightGuardsCard guards={nightGuards} />
      </ScrollView>
      </Inn>
    );
  }

  // Skjema (loading | ready | blocked)
  return (
    <Inn key="skjema" style={{ flex: 1 }}>
    <ScrollView style={styles.scrollBg} contentContainerStyle={styles.wrap}>
      {planModal}
      <Sidetopp tittel="Meld deg til stede i kveld" under="Kryss av så vi vet hvem som er på skolen i natt ved brann." style={{ marginBottom: 12 }} />

      <View style={{ gap: 8 }}>
        {win?.lateArrival && !win.lateArrival.expired
          // Vaktens «kommer ca. kl. …» vises hele dagen, også før vinduet
          // åpner, så eleven ser at avtalen er registrert og hva den gir.
          ? <Banner tone="amber" text={`Vakten vet at du kommer ca. kl. ${win.lateArrival.expectedAt} – du kan registrere deg til kl. ${win.lateArrival.until}`} />
          : state !== 'closed' && win?.state === 'late'
            ? <Banner tone="amber" text={`Fristen var kl. ${win.closesAt} – sen innsjekk er åpen til kl. ${win.lateUntil}`} />
            : null}
        {state === 'closed' && win
          ? <Banner text={`${win.state === 'before' ? `Registrering åpner kl. ${win.opensAt}` : `Registreringen stengte kl. ${win.closesAt}`} · åpent ${win.opensAt}–${win.closesAt}`} />
          : <Status {...campusBanner(geo)} />}
      </View>

      <View style={{ flex: 1, minHeight: 20 }} />
      <Button title="Jeg er til stede" color={C.green} onPress={submit} loading={busy} disabled={state !== 'ready'} style={{ height: 62 }} />
      <Text style={styles.hint}>{
        state === 'ready' ? msg
          : state === 'closed' && win
            ? (win.state === 'before'
                ? `Du kan melde deg til stede mellom kl. ${win.opensAt} og ${win.closesAt}.`
                : win.lateArrival?.expired
                  ? `Du var ventet kl. ${win.lateArrival.expectedAt}. Fristen din gikk ut kl. ${win.lateArrival.until} – si ifra til vakten.`
                  : 'Innsjekk for i kveld er stengt.')
            : state === 'blocked' ? msg
              : 'Sjekker posisjon…'
      }</Text>
      <Button title="Jeg er ikke på skolen i natt" color="#fff" textColor={C.slate} loading={awayBusy}
        onPress={markAway} style={{ height: 52, borderWidth: 1, borderColor: C.line2 }} />
      {tail ? (
        // Samme gule boks som advarselen før oppropet. Som en grå fotnote
        // druknet den ved siden av «Sjekker posisjon…» – og dette er beskjeden
        // som avgjør om eleven melder seg borte for riktig natt.
        <View style={styles.advarsel}>
          <Text style={styles.advarselTittel}>Før kl. {tail.nightEndsAt} gjelder dette natten som gikk</Text>
          <Text style={styles.advarselTekst}>
            Altså {formatNight(tail.nightDate)}. Skal du være borte i natt? Bruk «Planlegg fravær».
          </Text>
        </View>
      ) : null}
      <View style={{ height: 10 }} />
      {planButton}
      <NightGuardsCard guards={nightGuards} />
    </ScrollView>
    </Inn>
  );
}

const styles = StyleSheet.create({
  scrollBg: { flex: 1, backgroundColor: C.surface },
  wrap: { flexGrow: 1, padding: 22 },
  hint: { fontSize: 13, color: C.muted2, textAlign: 'center', marginTop: 14, marginBottom: 10 },
  advarsel: {
    backgroundColor: C.amberBg, borderWidth: 1, borderColor: C.amberLine,
    borderRadius: 8, padding: 15, marginTop: 12,
  },
  advarselTittel: { fontSize: 15, fontWeight: '600', color: C.amberInk, marginBottom: 4 },
  advarselTekst: { fontSize: 14, fontWeight: '500', color: C.amberInk, lineHeight: 20 },
  center: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  guardCard: { alignSelf: 'stretch', marginTop: 20, padding: 18 },
  guardHeader: { fontSize: 17, fontWeight: '600', color: C.ink, marginBottom: 6 },
  guardRow: { flexDirection: 'row', paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line },
  guardDay: { width: 96, fontSize: 15, color: C.muted },
  guardName: { flex: 1, fontSize: 15, color: C.ink },
  doneSub: { fontSize: 16, color: C.muted, lineHeight: 24, marginTop: 10 },
  dinnerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch', backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 14 },
});
