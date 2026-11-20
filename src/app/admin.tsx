import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { B2bSection } from '@/components/admin/B2bSection';
import { AdminsSection } from '@/components/admin/AdminsSection';
import { LoungesSection } from '@/components/admin/LoungesSection';
import { LogSection } from '@/components/admin/LogSection';
import { OverviewSection } from '@/components/admin/OverviewSection';
import { PhotosSection } from '@/components/admin/PhotosSection';
import { ReportsSection } from '@/components/admin/ReportsSection';
import { UsersSection } from '@/components/admin/UsersSection';
import { Loading } from '@/components/LoadStates';
import { TopBar } from '@/components/TopBar';
import { Button, Screen, Text } from '@/components/ui';
import { communityAvailable } from '@/lib/supabase';
import { useAuth } from '@/state/auth';
import { colors, space } from '@/theme/tokens';

const TABS = ['overview', 'reports', 'photos', 'users', 'admins', 'log', 'lounges', 'b2b'] as const;
type Tab = (typeof TABS)[number];

/**
 * Pannello admin (web: /admin). ATTENZIONE: il controllo `isAdmin` qui sotto è solo UX, per non mostrare una
 * schermata inutile. La sicurezza vera è sul server: ogni funzione `admin_*` e ogni policy RLS verificano
 * `is_admin()` e rifiutano chi non lo è, qualunque cosa faccia il client.
 * Finché l'utente non è riconosciuto admin non si monta nessuna sezione, quindi non parte nessuna chiamata.
 */
export default function AdminScreen() {
  const { t } = useTranslation();
  const auth = useAuth();

  let body;
  if (!communityAvailable) {
    body = <Text muted>{t('admin.error.community-unavailable')}</Text>;
  } else if (auth.status === 'loading' || (auth.status === 'in' && !auth.roleReady)) {
    body = <Loading />;
  } else if (auth.status === 'out') {
    body = (
      <View style={{ gap: space.md }}>
        <Text variant="heading">{t('admin.unauthorized.title')}</Text>
        <Text muted>{t('admin.signinRequired')}</Text>
        <Button label={t('admin.signIn')} onPress={() => router.push('/account')} />
      </View>
    );
  } else if (!auth.isAdmin) {
    body = (
      <View style={{ gap: space.md }}>
        <Text variant="heading">{t('admin.unauthorized.title')}</Text>
        <Text muted>{t('admin.unauthorized.body')}</Text>
        <Button label={t('nav.home')} kind="secondary" onPress={() => router.replace('/')} />
      </View>
    );
  } else {
    body = <Panel />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar backLabel={t('nav.back')} />
      <Screen>
        <View style={{ marginTop: space.sm, gap: space.lg }}>
          <Text variant="title" accessibilityRole="header">
            {t('admin.title')}
          </Text>
          {body}
        </View>
      </Screen>
    </View>
  );
}

function Panel() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('overview');
  // `key` cambia al tocco su «Aggiorna»: rimonta la sezione e ricarica i dati.
  const [round, setRound] = useState(0);
  return (
    <View style={{ gap: space.lg }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ gap: space.lg }}>
        {TABS.map((id) => (
          <Pressable
            key={id}
            onPress={() => setTab(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === id }}
            style={{
              minHeight: 44,
              justifyContent: 'center',
              borderBottomWidth: 2,
              borderBottomColor: tab === id ? colors.gold : 'transparent',
            }}
          >
            <Text variant="label" style={{ color: tab === id ? colors.navy : colors.textMuted }}>
              {t(`admin.tab.${id}`)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <Button label={t('admin.refresh')} kind="ghost" onPress={() => setRound((n) => n + 1)} />
      <View key={`${tab}-${round}`}>
        {tab === 'overview' && <OverviewSection />}
        {tab === 'reports' && <ReportsSection />}
        {tab === 'photos' && <PhotosSection />}
        {tab === 'users' && <UsersSection />}
        {tab === 'admins' && <AdminsSection />}
        {tab === 'log' && <LogSection />}
        {tab === 'lounges' && <LoungesSection />}
        {tab === 'b2b' && <B2bSection />}
      </View>
    </View>
  );
}
