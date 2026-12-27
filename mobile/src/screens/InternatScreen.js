// Internat: elevens egen fane for internatvask – hvem vasker denne uken, og
// hele rundgangen framover. Selve visningen er delt med kjøkkentjenesten.
// Her ligger også «Se mine prikker» (prikkesystemet, se Prikker.js).

import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { C, formatDateLong, todayStr } from '../theme';
import { Button, Sidetopp } from '../ui';
import DutyPlan from '../DutyPlan';
import { MinePrikkerModal } from '../Prikker';

export default function InternatScreen({ user }) {
  const [prikker, setPrikker] = useState(false);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.surface }} contentContainerStyle={{ padding: 22, paddingBottom: 40 }}>
      <Sidetopp tittel="Internat" under={formatDateLong(todayStr())} style={{ marginBottom: 0 }} />
      <Button
        title="Se mine prikker"
        onPress={() => setPrikker(true)}
        color="#fff"
        textColor={C.plum}
        style={{ marginTop: 18, height: 52, borderWidth: 1, borderColor: C.line2 }}
        fontSize={16}
      />
      <DutyPlan kind="dorm" user={user} style={{ marginTop: 20 }} showHeading={false} />
      <MinePrikkerModal visible={prikker} onClose={() => setPrikker(false)} />
    </ScrollView>
  );
}
