import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Loading, RetryLine } from '@/components/LoadStates';
import { Button, Sheet, Text } from '@/components/ui';
import type { LoadStatus } from '@/components/useLoader';
import { colors, space } from '@/theme/tokens';

const KNOWN = ['network', 'notAdmin', 'ownRole', 'notAvailable', 'community-unavailable', 'generic'];

/** Codice di errore → testo tradotto; un codice sconosciuto diventa «generic» (mai testo del server). */
export function errorText(t: TFunction, code: string): string {
  return t(`admin.error.${KNOWN.includes(code) ? code : 'generic'}`);
}

/** Esegue una sola azione alla volta: la guardia è sincrona, quindi il doppio tocco non parte due volte. */
export function useGuarded() {
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const run = async (action: () => Promise<void>, onError: (code: string) => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'generic');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return { busy, run };
}

export function Failure({ text }: { text: string }) {
  return (
    <Text variant="caption" accessibilityRole="alert" style={{ color: colors.access.none.fg }}>
      {text}
    </Text>
  );
}

export function Notice({ text }: { text: string | null }) {
  return text ? <Text accessibilityRole="alert">{text}</Text> : null;
}

/** Foglio di conferma per ogni azione che modifica dati: niente parte senza un secondo tocco esplicito. */
export function ConfirmSheet(props: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  destructive?: boolean;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet visible={props.visible} onClose={() => !props.busy && props.onCancel()}>
      <View style={{ gap: space.md }}>
        <Text variant="title" accessibilityRole="header">
          {props.title}
        </Text>
        <Text>{props.body}</Text>
        {props.error && <Failure text={props.error} />}
        <Button
          label={props.confirmLabel}
          kind={props.destructive ? 'destructive' : 'primary'}
          onPress={props.onConfirm}
          disabled={props.busy}
          accessibilityState={{ disabled: props.busy, busy: props.busy }}
        />
        <Button label={t('admin.cancel')} kind="ghost" onPress={props.onCancel} disabled={props.busy} />
      </View>
    </Sheet>
  );
}

/** Stato di caricamento di una sezione: spinner, errore con «Riprova», oppure il contenuto. */
export function LoadGate({
  status,
  loaded,
  reload,
  children,
}: {
  status: LoadStatus;
  loaded: boolean;
  reload: () => void;
  children: ReactNode;
}) {
  if (status === 'loading' && !loaded) return <Loading />;
  if (status === 'error' && !loaded) return <RetryLine onRetry={reload} />;
  return <>{children}</>;
}

export function formatDate(iso: string, lng: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(lng, { dateStyle: 'short', timeStyle: 'short' }).format(d);
}
