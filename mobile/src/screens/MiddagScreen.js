import React, { useState, useEffect, useCallback } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet, Linking, Alert } from 'react-native';
import { api, menyUrl } from '../api';
import { C, formatDateLong, todayStr } from '../theme';
import { Button, Card, Sidetopp } from '../ui';
import { Inn, Bytt, Utvid, Skjelett } from '../bevegelse';
import { hentHusket, husk, nåværendeRunde } from '../minne';
import DutyPlan from '../DutyPlan';

export default function MiddagScreen({ user }) {
  const [dinner, setDinner] = useState(() => hentHusket('middag') || undefined); // undefined = ikke hentet ennå
  const [busy, setBusy] = useState(false);
  const [menus, setMenus] = useState(() => hentHusket('menyer')); // null = ikke hentet ennå
  const [parsed, setParsed] = useState(() => hentHusket('menydager') || {}); // { [menuId]: { days, note } }

  const loadDinner = useCallback(async () => {
    const runde = nåværendeRunde();
    const d = await api('/api/dinner/status').catch(() => null);
    setDinner(d);
    husk('middag', d, runde);
  }, []);

  const loadMenus = useCallback(async () => {
    const runde = nåværendeRunde();
    const d = await api('/api/menus').catch(() => null);
    if (!d) { setMenus((m) => m || []); return; }
    setMenus(d.menus);
    husk('menyer', d.menus, runde);
    // Hent den tolkede menyen (dag for dag) for hver meny som er ferdig tolket.
    d.menus.filter((m) => m.parseStatus === 'ok').forEach((m) => {
      api(`/api/menus/${m.id}/parsed`)
        .then((p) => { if (p.status === 'ok' && p.menu) { husk('menydager', { ...hentHusket('menydager'), [m.id]: p.menu }, runde); setParsed((cur) => ({ ...cur, [m.id]: p.menu })); } })
        .catch(() => {});
    });
    // Tolkning pågår? Prøv igjen om litt så dagene dukker opp av seg selv.
    if (d.menus.some((m) => m.parseStatus === 'pending')) setTimeout(loadMenus, 5000);
  }, []);

  useEffect(() => {
    loadDinner();
    loadMenus();
  }, [loadDinner, loadMenus]);

  async function toggleDinner() {
    if (!dinner) return;
    setBusy(true);
    try { await api('/api/dinner/optout', { method: dinner.optedOut ? 'DELETE' : 'POST' }); await loadDinner(); }
    catch { /* ignorer */ } finally { setBusy(false); }
  }

  async function åpnePdf(id) {
    try { await Linking.openURL(await menyUrl(id)); }
    catch (ex) { Alert.alert('Kunne ikke åpne menyen', ex.message); }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.surface }} contentContainerStyle={{ padding: 22, paddingBottom: 40 }}>
      <Sidetopp tittel="Middag" under={formatDateLong(todayStr())} style={{ marginBottom: 4 }} />

      {/* Samme høyde som kortet som kommer, så resten av siden ikke flytter seg. */}
      {dinner === undefined ? (
        <Inn forsinkelse={150}>
          <Card style={{ marginTop: 16 }}>
            <Skjelett width="55%" height={17} />
            <Skjelett width="92%" style={{ marginTop: 14 }} />
            <Skjelett width="40%" style={{ marginTop: 6 }} />
            <Skjelett height={48} style={{ marginTop: 14, borderRadius: 8 }} />
          </Card>
        </Inn>
      ) : null}

      {dinner && (dinner.fromPeriod ? (
        <Card style={{ marginTop: 16 }}>
          <Text style={styles.cardTitle}>Meldt av middag i dag</Text>
          <Text style={styles.sub}>Del av et planlagt fravær. Endre det under «Brannliste → Planlegg fravær».</Text>
        </Card>
      ) : (
        <Card style={{ marginTop: 16 }}>
          <Bytt nøkkel={String(!!dinner.optedOut)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <View style={[styles.statusPrikk, { backgroundColor: dinner.optedOut ? C.redInk : C.greenInk }]} />
            <Text style={[styles.cardTitle, { color: dinner.optedOut ? C.redInk : C.greenInk }]}>
              {dinner.optedOut ? 'Du er meldt av middag i dag' : 'Du får middag i dag'}
            </Text>
          </View>
          <Text style={styles.sub}>{dinner.optedOut ? 'Kjøkkenet lager ikke mat til deg.' : 'Meld fra hvis du ikke skal spise, så unngår vi matsvinn.'}</Text>
          </Bytt>
          <Button
            title={dinner.optedOut ? 'Jeg spiser likevel middag' : 'Jeg spiser ikke i dag'}
            color={dinner.optedOut ? C.plum : '#fff'} textColor={dinner.optedOut ? '#fff' : C.slate}
            loading={busy} onPress={toggleDinner} fontSize={15}
            style={{ height: 48, marginTop: 14 }}
          />
        </Card>
      ))}

      {dinner && !dinner.homeDweller ? <FristBoks kitchenEmailTimes={dinner.kitchenEmailTimes} kitchenEmailAt={dinner.kitchenEmailAt} /> : null}

      <DutyPlan kind="kitchen" user={user} style={{ marginTop: 26 }} />

      <Text style={[styles.h1, { fontSize: 19, marginTop: 26 }]}>Ukemeny</Text>
      {!menus ? (
        <Card style={{ marginTop: 12 }}>
          <Skjelett width="60%" />
          <Skjelett width="85%" style={{ marginTop: 14 }} />
          <Skjelett width="72%" style={{ marginTop: 10 }} />
        </Card>
      ) : menus.length ? menus.map((m) => {
        const menu = parsed[m.id];
        const days = (menu?.days || []).filter((d) => (d.dishes && d.dishes.length) || d.day);
        return (
          <View key={m.id} style={styles.menuCard}>
            <View style={styles.menuHeader}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: C.ink }}>{m.title}</Text>
                {m.parseStatus === 'pending' ? <Text style={{ fontSize: 12.5, color: C.muted2, marginTop: 2 }}>Tolker meny…</Text> : null}
              </View>
              {m.hasFile ? (
                <Pressable onPress={() => åpnePdf(m.id)} style={styles.pdfBtn}>
                  <Text style={{ color: C.slate, fontWeight: '500', fontSize: 13 }}>Åpne PDF</Text>
                </Pressable>
              ) : null}
            </View>
            <Utvid åpen={days.length > 0}>{days.length ? (
              <View style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
                {days.map((d, i) => (
                  <View key={i} style={[styles.dayRow, i === 0 && { borderTopWidth: 0 }]}>
                    <Text style={styles.dayName}>{d.day}</Text>
                    <Text style={styles.dayDishes}>{d.dishes && d.dishes.length ? d.dishes.join('\n') : '—'}</Text>
                    {d.note ? <Text style={styles.dayNote}>{d.note}</Text> : null}
                  </View>
                ))}
                {menu.note ? <Text style={[styles.dayNote, { marginTop: 10 }]}>{menu.note}</Text> : null}
              </View>
            ) : null}</Utvid>
          </View>
        );
      }) : <Text style={[styles.sub, { marginTop: 8 }]}>Ingen meny lastet opp ennå.</Text>}
    </ScrollView>
  );
}

// Kjøkkenet får dagens oversikt på e-post på et fast klokkeslett – ett for
// hverdager og ett for helgen – og lager mat etter den. Boksen sier bare når
// fristene er, slik serveren har dem.
function FristBoks({ kitchenEmailTimes, kitchenEmailAt }) {
  let tekst;
  const { weekday, weekend } = kitchenEmailTimes || {};
  if (weekday && weekend) {
    tekst = weekday === weekend
      ? `Frist for å melde seg av middag: kl. ${weekday} hver dag.`
      : `Frist for å melde seg av middag: kl. ${weekday} på hverdager og kl. ${weekend} i helgen.`;
  } else if (kitchenEmailAt) {
    // Eldre server uten kitchenEmailTimes: bare dagens frist er kjent.
    tekst = `Frist for å melde seg av middag i dag: kl. ${kitchenEmailAt}.`;
  } else {
    tekst = 'Meld deg av så tidlig som mulig, helst før lunsj. Da vet kjøkkenet hvor mange som spiser, og vi kaster mindre mat.';
  }
  return (
    <View style={styles.frist}>
      <Text style={styles.fristTekst}>{tekst}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 24, fontWeight: '600', color: C.ink, letterSpacing: -0.5 },
  sub: { fontSize: 14, color: C.muted, lineHeight: 20, marginTop: 6 },
  statusPrikk: { width: 7, height: 7, borderRadius: 3.5 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: C.ink },
  frist: { marginTop: 12 },
  fristTekst: { fontSize: 14, lineHeight: 20, color: C.muted },
  menuCard: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 10, marginTop: 12, overflow: 'hidden' },
  menuHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  pdfBtn: { height: 38, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  dayRow: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line },
  dayName: { fontSize: 14, color: C.muted },
  dayDishes: { fontSize: 16, color: C.ink, marginTop: 2, lineHeight: 22 },
  dayNote: { fontSize: 12.5, color: C.muted, marginTop: 3, lineHeight: 18 },
});
