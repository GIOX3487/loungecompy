import '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, router } from 'expo-router';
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
import { AuthProvider, useAuth } from '@/state/auth';
import { LocalStateProvider } from '@/state/local';
import { colors } from '@/theme/tokens';

/** Quando parte il recupero password porta a /account, dovunque sia atterrato l'utente. Non imposta stato. */
function RecoveryRedirect() {
  const { recovery } = useAuth();
  useEffect(() => {
    if (recovery) router.replace('/account');
  }, [recovery]);
  return null;
}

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
      <StatusBar style="dark" />
        <RecoveryRedirect />
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          {/* Ogni schermata disegna la propria barra superiore (TopBar), quindi niente header nativo. */}
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="airport/[iata]" />
            <Stack.Screen name="lounge/[id]" />
            <Stack.Screen name="wallet" />
            <Stack.Screen name="account" />
          </Stack>
          {showSplash && <Splash onDone={endSplash} />}
        </View>
      </AuthProvider>
    </LocalStateProvider>
  );
}
