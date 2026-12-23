import React, { useState, useEffect, useCallback } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet, Linking } from 'react-native';
import { api, fileUrl } from '../api';
import { C, formatDateLong, todayStr } from '../theme';
import { Button, Card } from '../ui';
import DutyPlan from '../DutyPlan';

export default function MiddagScreen({ user }) {
  const [dinner, setDinner] = useState(null);
  const [busy, setBusy] = useState(false);
  const [menus, setMenus] = useState([]);
  const [parsed, setParsed] = useState({}); // { [menuId]: { days, note } }

  const loadDinner = useCallback(async () => {
    setDinner(await api('/api/dinner/status').catch(() => null));
  }, []);

  const loadMenus = useCallback(async () => {
    const d = await api('/api/menus').catch(() => null);
    if (!d) return;
    setMenus(d.menus);
    // Hent den tolkede menyen (dag for dag) for hver meny som er ferdig tolket.
    d.menus.filter((m) => m.parseStatus === 'ok').forEach((m) => {
      api(`/api/menus/${m.id}/parsed`)
        .then((p) => { if (p.status === 'ok' && p.menu) setParsed((cur) => ({ ...cur, [m.id]: p.menu })); })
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

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.surface }} contentContainerStyle={{ padding: 22, paddingBottom: 40 }}>
      <Text style={styles.h1}>Middag</Text>
      <Text style={styles.date}>{formatDateLong(todayStr())}</Text>

      {dinner && (dinner.fromPeriod ? (
        <Card style={{ marginTop: 16 }}>
          <Text style={styles.cardTitle}>Meldt av middag i dag</Text>
          <Text style={styles.sub}>Del av et planlagt fravær. Endre det under «Brannliste → Planlegg fravær».</Text>
        </Card>
      ) : (
        <Card style={{ marginTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <View style={[styles.statusPrikk, { backgroundColor: dinner.optedOut ? C.redInk : C.greenInk }]} />
            <Text style={[styles.cardTitle, { color: dinner.optedOut ? C.redInk : C.greenInk }]}>
              {dinner.optedOut ? 'Du er meldt av middag i dag' : 'Du får middag i dag'}
            </Text>
          </View>
          <Text style={styles.sub}>{dinner.optedOut ? 'Kjøkkenet lager ikke mat til deg.' : 'Meld fra hvis du ikke skal spise, så unngår vi matsvinn.'}</Text>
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
      {menus.length ? menus.map((m) => {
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
                <Pressable onPress={() => Linking.openURL(fileUrl(`/api/menus/${m.id}/file`))} style={styles.pdfBtn}>
                  <Text style={{ color: C.slate, fontWeight: '500', fontSize: 13 }}>Åpne PDF</Text>
                </Pressable>
              ) : null}
            </View>
            {days.length ? (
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
            ) : null}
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
  date: { fontSize: 13, fontWeight: '400', color: C.muted2, marginTop: 2 },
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
