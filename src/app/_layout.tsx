import '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { DemoBanner } from '@/components/DemoBanner';
import { Stack } from 'expo-router';
import Head from 'expo-router/head';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts,
  Jost_200ExtraLight,
  Jost_300Light,
  Jost_300Light_Italic,
  Jost_400Regular,
  Jost_500Medium,
} from '@expo-google-fonts/jost';
import { Splash } from '@/components/Splash';
import { restoreLanguage } from '@/i18n';
import { AuthProvider } from '@/state/auth';
import { CurrencyProvider } from '@/state/currency';
import { FavoritesProvider } from '@/state/favorites';
import { LocalStateProvider } from '@/state/local';
import { WalletSyncProvider } from '@/state/walletSync';
import { colors } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Jost_200ExtraLight,
    Jost_300Light,
    Jost_300Light_Italic,
    Jost_400Regular,
    Jost_500Medium,
  });
  const [langReady, setLangReady] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const endSplash = useCallback(() => setShowSplash(false), []);

  useEffect(() => {
    restoreLanguage().finally(() => setLangReady(true));
  }, []);

  const ready = (fontsLoaded || !!fontError) && langReady;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <LocalStateProvider>
      <CurrencyProvider>
      <AuthProvider>
      <WalletSyncProvider>
      <FavoritesProvider>
      {/* Solo web: icona, manifest e meta per «Aggiungi a Home» (file in /public). */}
      <Head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="LoungeCompy" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32.png" />
      </Head>
      <StatusBar style="dark" />
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <DemoBanner />
          {/* Ogni schermata disegna la propria barra superiore (TopBar), quindi niente header nativo. */}
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="airport/[iata]" />
            <Stack.Screen name="lounge/[id]" />
            <Stack.Screen name="wallet" />
            <Stack.Screen name="account" />
            <Stack.Screen name="dashboard" />
            <Stack.Screen name="feed" />
            <Stack.Screen name="pass" />
            <Stack.Screen name="admin" />
          </Stack>
          {showSplash && <Splash onDone={endSplash} />}
        </View>
      </FavoritesProvider>
      </WalletSyncProvider>
      </AuthProvider>
      </CurrencyProvider>
    </LocalStateProvider>
  );
}
