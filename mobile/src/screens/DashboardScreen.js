import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl, Pressable } from 'react-native';
import { api, resolveCampusStatus } from '../api';
import { C, formatTime, formatDateLong, formatDateShort, formatWeekRange, todayStr, greeting } from '../theme';
import { Card, Banner, Status, Note, Icon, campusBanner } from '../ui';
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
  const [fire, setFire] = useState(null);
  const [andakt, setAndakt] = useState(null);
  const [duties, setDuties] = useState({});  // { kitchen: {...}, dorm: {...} }
  const [todayMenu, setTodayMenu] = useState(null); // { dinner, guard } fra ukemenyen
  const [guests, setGuests] = useState([]); // egne gjester (venter/godkjent)
  const [practice, setPractice] = useState(null);   // øvekonkurransen, null = ikke lastet
  const [ovingOpen, setOvingOpen] = useState(false);
  const [geo, setGeo] = useState({ tone: 'grey', text: 'Sjekker posisjon…' });
  const [refreshing, setRefreshing] = useState(false);
  const today = todayStr();

  const load = useCallback(async () => {
    const kinds = Object.keys(DUTY_KINDS);
    const [f, a, t, g, p, ...d] = await Promise.all([
      api('/api/firelist/status').catch(() => null),
      api('/api/andakt/status').catch(() => null),
      api('/api/menus/today').catch(() => null),
      api('/api/firelist/guests/me').catch(() => null),
      api('/api/practice/status').catch(() => null),
      ...kinds.map((k) => api(`${DUTY_KINDS[k].base}/me`).catch(() => null)),
    ]);
    setFire(f);
    setAndakt(a);
    setTodayMenu(t);
    setGuests(g?.guests || []);
    setPractice(p);
    setDuties(Object.fromEntries(kinds.map((k, i) => [k, d[i]])));
  }, []);

  useEffect(() => {
    load();
    // Banneret oppdaterer seg selv: først et foreløpig svar hvis telefonen har
    // en fersk posisjon fra før, så det endelige. Avbrytes ved unmount.
    return resolveCampusStatus((s) => setGeo(campusBanner(s)));
  }, [load]);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  // Én statuslinje per rad i dagslista: [tone, tekst]. Uten tone er det bare en
  // opplysning, ikke noe som er godt eller galt.
  const brann = fire == null ? [null, 'Laster…']
    : fire.status === 'present' ? ['green', `Registrert kl. ${formatTime(fire.checkedAt)}`]
      : fire.status === 'away' ? [null, 'Meldt borte i natt']
        : ['red', 'Ikke registrert'];
  const andaktStatus = andakt == null ? [null, 'Laster…']
    : !andakt.registered ? [null, 'Ikke registrert ennå']
      : andakt.status === 'late' ? ['amber', 'Registrert for sent']
        : ['green', `Registrert kl. ${formatTime(andakt.checkedAt)}`];
  const dinner = todayMenu?.dinner;
  const guard = todayMenu?.guard;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.surface }}
      contentContainerStyle={{ padding: 22, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={styles.h1}>{greeting()}, {user.fullName.split(' ')[0]}</Text>
      <Text style={styles.date}>{formatDateLong(today)}</Text>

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
          <Pressable key={g.id} style={{ marginBottom: 12 }} onPress={() => goTo('brann')}>
            <Banner tone={approved ? 'green' : 'amber'}
              text={approved
                ? `Gjest godkjent: ${g.guestName} · ${place}${dates}`
                : `Gjest venter på godkjenning: ${g.guestName}`} />
          </Pressable>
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

      {/* Dagens liste: én rad per ting eleven skal forholde seg til. */}
      <View style={styles.dag}>
        <Rad farge={C.dotCoral} navn="Brannliste i kveld" tone={brann[0]} verdi={brann[1]} onPress={() => goTo('brann')} forst />
        <Rad farge={C.dotBlue} navn="Andakt i dag" tone={andaktStatus[0]} verdi={andaktStatus[1]} onPress={() => goTo('andakt')} />
        {dinner ? (
          <Rad farge={C.dotYellow} navn="Middag" onPress={() => goTo('middag')}
            verdi={dinner.dishes.join(', ') + (dinner.note ? `\n${dinner.note}` : '')} />
        ) : null}
        {guard ? <Rad farge={C.dotGreen} navn="Internatvakt i natt" verdi={guard.name} /> : null}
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

      <Status tone={geo.tone} text={geo.text} size={14} style={{ marginTop: 14 }} />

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

// Uten onPress er raden bare en opplysning, og får ingen pil.
function Rad({ farge, navn, tone, verdi, onPress, forst }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress}
      style={({ pressed }) => [styles.rad, forst && { borderTopWidth: 0 }, pressed && { backgroundColor: C.tint }]}>
      <Note color={farge} />
      <View style={{ flex: 1 }}>
        <Text style={styles.radNavn}>{navn}</Text>
        {tone ? <Status tone={tone} text={verdi} /> : <Text style={styles.radVerdi}>{verdi}</Text>}
      </View>
      {onPress ? <Icon name="next" size={20} color={C.muted2} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 27, fontWeight: '600', color: C.ink, letterSpacing: -0.5 },
  date: { fontSize: 15, color: C.muted, marginTop: 3, marginBottom: 20 },
  dutyCard: { marginBottom: 12, backgroundColor: C.amberBg, borderColor: C.amberLine, paddingVertical: 14, paddingHorizontal: 16 },
  dutyTitle: { fontSize: 16, fontWeight: '600', color: C.amberInk },
  dutySub: { fontSize: 14.5, color: C.amberInk, marginTop: 3, lineHeight: 20 },
  dag: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 10, overflow: 'hidden', marginTop: 6 },
  rad: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: C.line },
  radNavn: { fontSize: 16, fontWeight: '600', color: C.ink, marginBottom: 2 },
  radVerdi: { fontSize: 15, color: C.muted, lineHeight: 21 },
  loggUt: { fontSize: 15, color: C.slate, textDecorationLine: 'underline', textDecorationColor: C.line2 },
});
