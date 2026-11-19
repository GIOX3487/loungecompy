import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Text } from '@/components/ui';
import { useLoader } from '@/components/useLoader';
import { adminReports, resolveReport } from '@/data/admin';
import { allowedReportActions, type AdminReport, type ReportAction } from '@/domain/admin';
import { space } from '@/theme/tokens';
import { ConfirmSheet, LoadGate, Notice, errorText, formatDate, useGuarded } from './common';
import { PhotoPreview } from './PhotoPreview';

export function ReportsSection() {
  const { t, i18n } = useTranslation();
  const { status, data, loaded, reload } = useLoader(adminReports, 'reports');
  const { busy, run } = useGuarded();
  const [pending, setPending] = useState<{ report: AdminReport; action: ReportAction } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const confirm = () => {
    if (!pending) return;
    return run(
      async () => {
        setError(null);
        await resolveReport(pending.report, pending.action);
        setPending(null);
        setNotice(t('admin.done'));
        reload();
      },
      (code) => setError(errorText(t, code)),
    );
  };

  return (
    <LoadGate status={status} loaded={loaded} reload={reload}>
      <View style={{ gap: space.md }}>
        <Notice text={notice} />
        {data?.length === 0 && <Text muted>{t('admin.reports.empty')}</Text>}
        {data?.map((r) => (
          <Card key={r.id}>
            <Text variant="caption" muted>
              {[
                t(`admin.reports.type.${r.type}`),
                r.loungeId,
                formatDate(r.createdAt, i18n.language),
                r.reporter ? t('admin.reports.by', { name: r.reporter }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {r.type === 'photo' && r.detail ? <PhotoPreview path={r.detail} /> : r.detail ? <Text>{r.detail}</Text> : null}
            {r.reason && <Text variant="caption">{t('admin.reports.reason', { reason: r.reason })}</Text>}
            <View style={{ gap: space.sm, marginTop: space.sm }}>
              {allowedReportActions(r.type).map((a) => (
                <Button
                  key={a}
                  label={t(`admin.reports.action.${a}`)}
                  kind={a === 'dismiss' ? 'secondary' : 'destructive'}
                  onPress={() => {
                    setError(null);
                    setNotice(null);
                    setPending({ report: r, action: a });
                  }}
                />
              ))}
            </View>
          </Card>
        ))}
        <ConfirmSheet
          visible={pending !== null}
          title={pending ? t(`admin.reports.action.${pending.action}`) : ''}
          body={pending ? t(`admin.reports.confirm.${pending.action}`) : ''}
          confirmLabel={t('admin.confirm')}
          destructive={pending?.action !== 'dismiss'}
          busy={busy}
          error={error}
          onConfirm={confirm}
          onCancel={() => setPending(null)}
        />
      </View>
    </LoadGate>
  );
}
