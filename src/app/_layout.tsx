import '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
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
      <AuthProvider>
      <WalletSyncProvider>
      <FavoritesProvider>
      <StatusBar style="dark" />
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          {/* Ogni schermata disegna la propria barra superiore (TopBar), quindi niente header nativo. */}
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="airport/[iata]" />
            <Stack.Screen name="lounge/[id]" />
            <Stack.Screen name="wallet" />
            <Stack.Screen name="account" />
            <Stack.Screen name="dashboard" />
            <Stack.Screen name="admin" />
          </Stack>
          {showSplash && <Splash onDone={endSplash} />}
        </View>
      </FavoritesProvider>
      </WalletSyncProvider>
      </AuthProvider>
    </LocalStateProvider>
  );
}
