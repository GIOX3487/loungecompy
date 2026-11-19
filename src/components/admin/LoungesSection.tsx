import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Field, Text } from '@/components/ui';
import { useLoader } from '@/components/useLoader';
import { getLounge, listLounges, updateLounge } from '@/data/admin';
import { LOUNGE_FIELDS, LOUNGE_STATUSES, buildLoungePatch, type LoungeField, type LoungeFields, type LoungeRecord } from '@/domain/admin';
import { colors, radius, space } from '@/theme/tokens';
import { ConfirmSheet, Failure, LoadGate, Notice, errorText, useGuarded } from './common';

const STATUS_KEY: Record<string, string> = { '': 'active', 'chiusa temporaneamente': 'temp', chiusa: 'closed' };

export function LoungesSection() {
  const { t } = useTranslation();
  const list = useLoader(listLounges, 'lounges');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  return pickedId === null ? (
    <Picker
      loader={list}
      notice={notice}
      onPick={(id) => {
        setNotice(null);
        setPickedId(id);
      }}
    />
  ) : (
    <View style={{ gap: space.md }}>
      <Button label={t('admin.lounges.change')} kind="ghost" onPress={() => setPickedId(null)} />
      <Editor
        key={pickedId}
        id={pickedId}
        onSaved={() => {
          setNotice(t('admin.lounges.saved'));
          setPickedId(null);
        }}
      />
    </View>
  );
}

function Picker({
  loader,
  notice,
  onPick,
}: {
  loader: ReturnType<typeof useLoader<Awaited<ReturnType<typeof listLounges>>>>;
  notice: string | null;
  onPick: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const all = loader.data ?? [];
    return (needle ? all.filter((l) => `${l.name} ${l.airport}`.toLowerCase().includes(needle)) : all).slice(0, 30);
  }, [loader.data, q]);
  return (
    <LoadGate status={loader.status} loaded={loader.loaded} reload={loader.reload}>
      <View style={{ gap: space.sm }}>
        <Notice text={notice} />
        <Field
          value={q}
          onChangeText={setQ}
          placeholder={t('admin.lounges.search')}
          accessibilityLabel={t('admin.lounges.search')}
          autoCapitalize="none"
        />
        {shown.length === 0 && <Text muted>{t('admin.lounges.notFound')}</Text>}
        {shown.map((l) => (
          <Pressable key={l.id} accessibilityRole="button" onPress={() => onPick(l.id)} style={{ minHeight: 48, justifyContent: 'center' }}>
            <Text>{l.name}</Text>
            <Text variant="caption" muted>
              {l.airport}
            </Text>
          </Pressable>
        ))}
      </View>
    </LoadGate>
  );
}

function Editor({ id, onSaved }: { id: string; onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const { status, data, loaded, reload } = useLoader(() => getLounge(id), id);
  return (
    <LoadGate status={status} loaded={loaded} reload={reload}>
      {data === null && loaded ? <Text muted>{t('admin.lounges.notFound')}</Text> : null}
      {data && <Form record={data} lng={i18n.language} onSaved={onSaved} />}
    </LoadGate>
  );
}

function Form({ record, lng, onSaved }: { record: LoungeRecord; lng: string; onSaved: () => void }) {
  const { t } = useTranslation();
  const { busy, run } = useGuarded();
  const [draft, setDraft] = useState<LoungeFields>(record.fields);
  const [confirming, setConfirming] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const built = buildLoungePatch(record.fields, draft);
  const changed = built.ok ? (Object.keys(built.patch) as LoungeField[]) : [];

  const set = (f: LoungeField, v: string) => {
    setFormError(null);
    setDraft((d) => ({ ...d, [f]: v }));
  };

  const review = () => {
    if (!built.ok) {
      setFormError(t(`admin.lounges.error.${built.error}`, { field: t(`admin.lounges.field.${built.field}`) }));
      return;
    }
    if (changed.length === 0) {
      setFormError(t('admin.lounges.noChanges'));
      return;
    }
    setError(null);
    setConfirming(true);
  };

  const save = () => {
    if (!built.ok) return;
    const patch = built.patch;
    return run(
      async () => {
        setError(null);
        await updateLounge(record.id, patch);
        setConfirming(false);
        onSaved();
      },
      (code) => setError(errorText(t, code)),
    );
  };

  const checkedText = record.checked
    ? t('admin.lounges.verified', { date: formatDay(record.checked, lng) })
    : t('admin.lounges.verifiedUnknown');

  return (
    <View style={{ gap: space.md }}>
      <Text variant="heading">
        {record.name}
        {record.airport ? ` · ${record.airport}` : ''}
      </Text>
      <Text variant="caption" muted>
        {t('admin.lounges.warning')}
      </Text>
      <Text variant="caption" muted>
        {checkedText}
      </Text>

      {LOUNGE_FIELDS.map((f) =>
        f === 'status' ? (
          <View key={f} style={{ gap: space.xs }}>
            <Text variant="caption" muted>
              {t('admin.lounges.field.status')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {LOUNGE_STATUSES.map((s) => (
                <Pressable
                  key={s || 'active'}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: draft.status === s }}
                  onPress={() => set('status', s)}
                  style={{
                    minHeight: 40,
                    paddingHorizontal: space.md,
                    justifyContent: 'center',
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    borderColor: draft.status === s ? colors.gold : colors.border,
                    backgroundColor: draft.status === s ? colors.goldSoft : colors.surface,
                  }}
                >
                  <Text variant="label">{t(`admin.lounges.status.${STATUS_KEY[s]}`)}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <View key={f}>
            <Text variant="caption" muted>
              {t(`admin.lounges.field.${f}`)}
            </Text>
            <Field
              value={draft[f]}
              onChangeText={(v) => set(f, v)}
              accessibilityLabel={t(`admin.lounges.field.${f}`)}
              multiline={f === 'note'}
            />
          </View>
        ),
      )}

      {formError && <Failure text={formError} />}
      <Button label={t('admin.lounges.save')} onPress={review} disabled={busy} />

      <ConfirmSheet
        visible={confirming}
        title={t('admin.lounges.confirmTitle')}
        body={t('admin.lounges.confirmBody', {
          name: record.name,
          fields: changed.map((f) => t(`admin.lounges.field.${f}`)).join(', '),
        })}
        confirmLabel={t('admin.confirm')}
        busy={busy}
        error={error}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </View>
  );
}

function formatDay(iso: string, lng: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(lng, { dateStyle: 'medium' }).format(d);
}
