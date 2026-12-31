import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

// Androids tilbakeknapp og tilbakebevegelse. Uten dette forlater eleven appen
// uansett hvilken fane de står på. Er `aktiv` usann, gjør systemet som vanlig.
// Den som slås på sist, får trykket først. Åpne <Modal>-er tar det selv, via
// onRequestClose. På iOS skjer det ingenting.
export function useTilbake(aktiv, handling) {
  const siste = useRef(handling);
  siste.current = handling;
  useEffect(() => {
    if (!aktiv) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      siste.current();
      return true;
    });
    return () => sub.remove();
  }, [aktiv]);
}
