import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl, Pressable } from 'react-native';
import { Trykk, Utvid, Bytt, Skjelett } from '../bevegelse';
import { hentHusket, husk, nåværendeRunde } from '../minne';
import { api, resolveCampusStatus } from '../api';
import { C, formatTime, formatDateLong, formatDateShort, formatWeekRange, todayStr, greeting } from '../theme';
import { Card, Banner, Status, Note, Icon, Sidetopp, campusBanner } from '../ui';
import { DUTY_KINDS } from '../DutyPlan';
import Versjon from '../Versjon';
import OvingModal from './OvingModal';

// Totaltid i øvekonkurransen, kort form: «2 t 15 min».
function practiceTotal(sek) {
  const n = Math.max(0, Math.round(sek || 0));
  if (n < 60) return `${n} sek`;
  const t = Math.floor(n / 3600);
  const m = Math.round((n % 3600) / 60);
  if (!t) return `${m} min`;
  return m ? `${t} t ${m} min` : `${t} t`;
}

// «sammen med X og Y» – hvem eleven deler tjenesteuken med. Samme elev kan stå
// på flere oppgaver samme uke, så navnene må være unike.
function dutyPartners(week, meId) {
  const others = [...new Set(week.students.filter((s) => s.id !== meId).map((s) => s.fullName))];
  if (!others.length) return '';
  const list = others.length === 1 ? others[0] : `${others.slice(0, -1).join(', ')} og ${others[others.length - 1]}`;
  return ` · sammen med ${list}`;
}

// «80-gongen, KJØKKEN · 1 av 2 signert» – elevens egne oppgaver i vaskeuken.
// Tom streng når tjenesten ikke har oppgaver (kjøkkentjeneste).
function dutyTaskSummary(week, meId) {
  const mine = week.students.filter((s) => s.id === meId && s.task);
  if (!mine.length) return '';
  const signert = mine.filter((s) => s.done).length;
  const status = signert === mine.length
    ? ' · alt signert'
    : ` · ${signert} av ${mine.length} signert`;
  return `\n${mine.map((s) => s.task.title).join(', ')}${status}`;
}

export default function DashboardScreen({ user, onLogout, goTo }) {
  // Alt på siden hentes samlet og settes samlet, så den legger seg i ett.
  // null = ikke hentet ennå. Var vi her nettopp, vises det vi så da imens.
  const [data, setData] = useState(() => hentHusket('hjem'));
  const [ovingOpen, setOvingOpen] = useState(false);
  const [geo, setGeo] = useState(campusBanner(null));
  const [refreshing, setRefreshing] = useState(false);
  const today = todayStr();

  const load = useCallback(async () => {
    const runde = nåværendeRunde();
    const kinds = Object.keys(DUTY_KINDS);
    const [f, a, t, g, p, ...d] = await Promise.all([
      api('/api/firelist/status').catch(() => null),
      api('/api/andakt/status').catch(() => null),
      api('/api/menus/today').catch(() => null),
      api('/api/firelist/guests/me').catch(() => null),
      api('/api/practice/status').catch(() => null),
      ...kinds.map((k) => api(`${DUTY_KINDS[k].base}/me`).catch(() => null)),
    ]);
    const ny = {
      fire: f,
      andakt: a,
      todayMenu: t, // { dinner, guard } fra ukemenyen
      guests: g?.guests || [], // egne gjester (venter/godkjent)
      practice: p, // øvekonkurransen
      duties: Object.fromEntries(kinds.map((k, i) => [k, d[i]])), // { kitchen: {...}, dorm: {...} }
    };
    setData(ny);
    // Et mislykket svar skal ikke huskes som «ingen status».
    if (f && a) husk('hjem', ny, runde);
  }, []);

  useEffect(() => {
    load();
    // Banneret oppdaterer seg selv: først et foreløpig svar hvis telefonen har
    // en fersk posisjon fra før, så det endelige. Avbrytes ved unmount.
    return resolveCampusStatus((s) => setGeo(campusBanner(s)));
  }, [load]);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const { fire, andakt, todayMenu, guests = [], practice, duties = {} } = data || {};

  // Registreringen er åpen og eleven mangler på lista: da er dette det eneste
  // på siden som haster, og det får en egen flate øverst. Ellers er
  // brannlisten en vanlig rad blant de andre.
  const krever = !!fire && !fire.status && !!fire.window?.isOpen;

  // Én statuslinje per rad i dagslista: [tone, tekst]. Uten tone er det bare en
  // opplysning, ikke noe som er godt eller galt. Uten tekst: ikke hentet ennå.
  const FEIL = [null, 'Fikk ikke hentet status. Dra ned for å prøve igjen.'];
  const brann = !data ? [] : fire == null ? FEIL
    : fire.status === 'present' ? ['green', `Registrert kl. ${formatTime(fire.checkedAt)}`]
      : fire.status === 'away' ? [null, 'Meldt borte i natt']
        : fire.window?.state === 'before' ? [null, `Registreringen åpner kl. ${fire.window.opensAt}`]
          : ['red', 'Ikke registrert'];
  const andaktStatus = !data ? [] : andakt == null ? FEIL
    : !andakt.registered ? [null, 'Ikke registrert ennå']
      : andakt.status === 'late' ? ['amber', 'Registrert for sent']
        : ['green', `Registrert kl. ${formatTime(andakt.checkedAt)}`];
  const dinner = todayMenu?.dinner;
  const guard = todayMenu?.guard;
  const harBeskjeder = guests.length > 0 || Object.values(duties).some((d) => d?.thisWeek || d?.nextWeek);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.surface }}
      contentContainerStyle={{ padding: 22, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Sidetopp tittel={`${greeting()}, ${user.fullName.split(' ')[0]}`} under={formatDateLong(today)} />

      <Utvid åpen={krever}>
        <MeldDeg vindu={fire?.window} onPress={() => goTo('brann')} />
      </Utvid>

      <Utvid åpen={harBeskjeder}>

      {/* Gjeste-status: venter på godkjenning / godkjent med tildelt rom. */}
      {guests.map((g) => {
        // Samme formatering som elevappen på nett, så de to viser identisk tekst.
        // (Intervallet viste tidligere rå ISO-datoer: «2026-08-28 – 2026-08-29».)
        const dates = g.startDate === g.endDate
          ? formatDateShort(g.startDate)
          : `${formatDateShort(g.startDate)} – ${formatDateShort(g.endDate)}`;
        const approved = g.status === 'approved';
        const place = approved && g.dorm ? `${g.dorm}${g.room ? ' · rom ' + g.room : ''} · ` : '';
        return (
          <Trykk key={g.id} ned={0.98} style={{ marginBottom: 12 }} onPress={() => goTo('brann')}>
            <Banner tone={approved ? 'green' : 'amber'}
              text={approved
                ? `Gjest godkjent: ${g.guestName} · ${place}${dates}`
                : `Gjest venter på godkjenning: ${g.guestName}`} />
          </Trykk>
        );
      })}

      {/* Ukestjeneste: tydelig kort i tjenesteuken, diskret varsel uken før.
          Samme oppsett for kjøkkentjeneste og internatvask – har eleven begge
          samme uke, står de under hverandre. */}
      {/* Denne uken før neste uke: det som haster skal stå øverst. */}
      {Object.entries(DUTY_KINDS)
        .sort(([a], [b]) => (duties[b]?.thisWeek ? 1 : 0) - (duties[a]?.thisWeek ? 1 : 0))
        .map(([kind, cfg]) => {
        const d = duties[kind];
        if (d?.thisWeek) {
          return (
            <Card key={kind} style={styles.dutyCard} onPress={() => goTo(cfg.tab)}>
              <Text style={styles.dutyTitle}>Du har {cfg.liten} denne uken</Text>
              <Text style={styles.dutySub}>
                Uke {d.thisWeek.isoWeek} · {formatWeekRange(d.thisWeek.weekStart, d.thisWeek.weekEnd)}
                {dutyPartners(d.thisWeek, user.id)}
                {dutyTaskSummary(d.thisWeek, user.id)}
              </Text>
            </Card>
          );
        }
        if (d?.nextWeek) {
          return (
            <View key={kind} style={{ marginBottom: 14 }}>
              <Banner text={`Du har ${cfg.liten} neste uke · uke ${d.nextWeek.isoWeek}`} />
            </View>
          );
        }
        return null;
      })}
      </Utvid>

      {/* Dagens liste: én rad per ting eleven skal forholde seg til. */}
      <View style={styles.dag}>
        {krever ? null : (
          <Rad farge={C.dotCoral} navn="Brannliste i kveld" tone={brann[0]} verdi={brann[1]} onPress={() => goTo('brann')} forst />
        )}
        <Rad farge={C.dotBlue} navn="Andakt i dag" tone={andaktStatus[0]} verdi={andaktStatus[1]} onPress={() => goTo('andakt')} forst={krever} />
        <Utvid åpen={!!dinner}>{dinner ? (
          <Rad farge={C.dotYellow} navn="Middag" onPress={() => goTo('middag')}
            verdi={dinner.dishes.join(', ') + (dinner.note ? `\n${dinner.note}` : '')} />
        ) : null}</Utvid>
        <Utvid åpen={!!guard}>{guard ? <Rad farge={C.dotGreen} navn="Internatvakt i natt" verdi={guard.name} /> : null}</Utvid>
        {/* Øvekonkurranse: bare synlig mens en konkurranse faktisk pågår. Den
            arrangeres av og til, og en rad som står tom resten av året ville
            bare vært støy på hjemskjermen.
            Er konkurransen fryst, blir raden stående ut perioden – forsvant den,
            ville elevene trodd at konkurransen var avlyst. inPeriod er ny; || active
            holder raden på plass mot en server som ikke sender feltet ennå. */}
        {practice?.competition?.active || practice?.competition?.inPeriod ? (
          <Rad farge={C.plum} navn="Øvekonkurranse" onPress={() => setOvingOpen(true)}
            verdi={practice.competition.frozen
              ? 'Fryst av skolen – stillingen står stille'
              : practice.pending
                ? 'Du har en økt som pågår – trykk for å fortsette'
                : practice.totalSeconds
                  ? `Du har øvd ${practiceTotal(practice.totalSeconds)} så langt`
                  : 'Start en økt og få tiden registrert'} />
        ) : null}
      </View>

      <Status {...geo} size={14} style={{ marginTop: 14 }} />

      <Pressable onPress={onLogout} hitSlop={10} style={{ marginTop: 34, alignSelf: 'flex-start' }}>
        <Text style={styles.loggUt}>Logg ut</Text>
      </Pressable>

      {/* Hvilken app og hvilken oppdatering som kjører. Diskret, men det gjør
          «hvilken versjon har du?» til et spørsmål eleven kan svare på. */}
      <Versjon />

      <OvingModal visible={ovingOpen} onClose={() => { setOvingOpen(false); load(); }} />
    </ScrollView>
  );
}

// Kveldens ene oppgave. Plommeflaten finnes bare så lenge eleven mangler på
// lista: når eleven er registrert, blir den til en vanlig rad.
function MeldDeg({ vindu, onPress }) {
  const frist = vindu?.state === 'late'
    ? (vindu.lateUntil ? `Fristen har gått ut, men du kan registrere deg til kl. ${vindu.lateUntil}.` : 'Fristen har gått ut, men lista er fortsatt åpen.')
    : vindu?.closesAt ? `Fristen er kl. ${vindu.closesAt}.` : 'Gjelder natten som kommer.';
  return (
    <Trykk onPress={onPress} ned={0.98} style={styles.meld} accessibilityRole="button"
      accessibilityLabel={`Du er ikke registrert på brannlisten. ${frist} Meld deg til stede`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Note color={C.dotCoral} />
        <Text style={styles.meldMerke}>Brannliste i kveld</Text>
      </View>
      <Text style={styles.meldTittel}>Du er ikke registrert ennå</Text>
      <Text style={styles.meldSub}>{frist}</Text>
      <View style={styles.meldKnapp}>
        <Text style={styles.meldKnappTekst}>Meld deg til stede</Text>
        <Icon name="next" size={20} color={C.plum} />
      </View>
    </Trykk>
  );
}

// Uten onPress er raden bare en opplysning, og får ingen pil. Uten verdi er
// den ikke hentet ennå.
function Rad({ farge, navn, tone, verdi, onPress, forst }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress}
      style={({ pressed }) => [styles.rad, forst && { borderTopWidth: 0 }, pressed && { backgroundColor: C.tint }]}>
      <Note color={farge} />
      <View style={{ flex: 1 }}>
        <Text style={styles.radNavn}>{navn}</Text>
        <Bytt nøkkel={verdi ?? 'laster'}>
          {verdi == null ? <Skjelett width="55%" height={13} style={{ marginVertical: 4 }} />
            : tone ? <Status tone={tone} text={verdi} />
              : <Text style={styles.radVerdi}>{verdi}</Text>}
        </Bytt>
      </View>
      {onPress ? <Icon name="next" size={20} color={C.muted2} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  meld: { backgroundColor: C.plum, borderRadius: 10, padding: 20, marginBottom: 14 },
  meldMerke: { fontSize: 15, color: '#d9ccd3' },
  meldTittel: { fontSize: 23, fontWeight: '600', color: '#fff', letterSpacing: -0.4, lineHeight: 29, marginTop: 10 },
  meldSub: { fontSize: 15, color: '#d9ccd3', lineHeight: 21, marginTop: 4 },
  meldKnapp: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18,
    backgroundColor: '#fff', borderRadius: 8, minHeight: 50, paddingLeft: 16, paddingRight: 12,
  },
  meldKnappTekst: { fontSize: 17, fontWeight: '500', color: C.plum },
  dutyCard: { marginBottom: 12, backgroundColor: C.amberBg, borderColor: C.amberLine, paddingVertical: 14, paddingHorizontal: 16 },
  dutyTitle: { fontSize: 16, fontWeight: '600', color: C.amberInk },
  dutySub: { fontSize: 14.5, color: C.amberInk, marginTop: 3, lineHeight: 20 },
  dag: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 10, overflow: 'hidden', marginTop: 6 },
  rad: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: C.line },
  radNavn: { fontSize: 16, fontWeight: '600', color: C.ink, marginBottom: 2 },
  radVerdi: { fontSize: 15, color: C.muted, lineHeight: 21 },
  loggUt: { fontSize: 15, color: C.slate, textDecorationLine: 'underline', textDecorationColor: C.line2 },
});
