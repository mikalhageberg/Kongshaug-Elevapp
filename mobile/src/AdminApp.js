import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { api } from './api';
import { C } from './theme';
import { TabBar } from './ui';
import { Overgang } from './bevegelse';
import { useTilbake } from './tilbake';
import BrannlisteAdminScreen from './screens/admin/BrannlisteAdminScreen';
import VarslerScreen from './screens/admin/VarslerScreen';
import VaktScreen from './screens/admin/VaktScreen';

// Administratorens app. Bevisst mye smalere enn elevappen: brannlisten,
// varslene og vakten, ingenting annet. Alt det andre – brukere, andakt,
// gjester, menyer – hører hjemme på adminsiden, der man sitter ned og har
// tastatur.
//
// De tre fanene henger sammen: uten vakt gir Brannliste ingenting, og knappen
// der sender rett til Vakt.
const TABS = [
  { key: 'brann', label: 'Brannliste', icon: 'flame', farge: C.dotCoral },
  { key: 'varsler', label: 'Varsler', icon: 'bell', farge: C.dotYellow },
  { key: 'vakt', label: 'Vakt', icon: 'shield', farge: C.dotGreen },
];

// Hvor ofte telleren hentes mens appen står åpen. Vaktvarselet kommer på et
// tidspunkt vakten ikke nødvendigvis følger med på, og da skal merket dukke
// opp av seg selv i stedet for ved neste fanebytte.
const TELLER_INTERVALL_MS = 60 * 1000;

export default function AdminApp({ user, onLogout, insets }) {
  const [tab, setTab] = useState('brann');
  const [ulest, setUlest] = useState(0);
  // Endres vakten, skal brannlisten lastes på nytt neste gang den vises –
  // ellers står «Du har ikke vakten» igjen etter at koden nettopp ble skannet.
  const [vaktNøkkel, setVaktNøkkel] = useState(0);
  const [varselNøkkel, setVarselNøkkel] = useState(0);
  const forrigeTab = useRef(tab);

  const hentUlest = useCallback(async () => {
    try { const r = await api('/api/notifications/unread-count'); setUlest(r.count); }
    catch { /* stille: et manglende merke skal ikke gi feilmelding */ }
  }, []);

  useEffect(() => {
    hentUlest();
    const timer = setInterval(hentUlest, TELLER_INTERVALL_MS);
    // Kommer appen fram igjen etter å ha ligget i bakgrunnen, er telleren
    // gjerne foreldet – da er det nettopp da et nytt varsel kan ha kommet.
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') hentUlest(); });
    // Kommer varselet mens appen er framme, skal merket dukke opp med det
    // samme – ikke først ved neste gjennomløp.
    const mottatt = Notifications.addNotificationReceivedListener(() => hentUlest());
    return () => { clearInterval(timer); sub.remove(); mottatt.remove(); };
  }, [hentUlest]);

  // Trykker vakten på selve varselet, er det senteret hun vil til. Ligger for
  // seg selv fordi den også må virke når appen startes av trykket.
  useEffect(() => {
    const trykk = Notifications.addNotificationResponseReceivedListener(() => bytt('varsler'));
    return () => trykk.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Åpnes Varsler på nytt, skal lista hentes på nytt – ikke vises slik den så
  // ut forrige gang fanen var framme.
  function bytt(ny) {
    if (ny === 'varsler' && forrigeTab.current !== 'varsler') setVarselNøkkel((n) => n + 1);
    forrigeTab.current = ny;
    setTab(ny);
  }

  useTilbake(tab !== 'brann', () => bytt('brann'));

  return (
    <View style={{ flex: 1 }}>
      <Overgang indeks={TABS.findIndex((t) => t.key === tab)} style={{ flex: 1 }}>
        {tab === 'brann' && (
          <BrannlisteAdminScreen key={vaktNøkkel} onNeedWatch={() => bytt('vakt')} />
        )}
        {tab === 'varsler' && (
          <VarslerScreen key={varselNøkkel} onLest={() => setUlest(0)} />
        )}
        {tab === 'vakt' && (
          <VaktScreen
            user={user}
            onLogout={onLogout}
            onChanged={() => setVaktNøkkel((n) => n + 1)}
          />
        )}
      </Overgang>

      <TabBar tabs={TABS} active={tab} onSelect={bytt} bottom={insets.bottom} badges={{ varsler: ulest }} />
    </View>
  );
}
