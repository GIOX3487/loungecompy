import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FavoritesPage, RankingPage, StatsPage, VisitsPage } from '@/components/DashboardPages';
import { Pager } from '@/components/Pager';
import { TopBar } from '@/components/TopBar';
import { Screen, Text } from '@/components/ui';
import { colors, space } from '@/theme/tokens';

/** Dashboard nell'area account: Visite, Preferiti, Classifica live, Statistiche (sezioni scorrevoli o a pulsanti). */
export default function DashboardScreen() {
  const { t } = useTranslation();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar backLabel={t('nav.back')} />
      <Screen>
        <View style={{ marginTop: space.sm, gap: space.lg }}>
          <Text variant="title" accessibilityRole="header">
            {t('dashboard.title')}
          </Text>
          <Pager
            labels={[t('dashboard.section.visits'), t('dashboard.section.favorites'), t('dashboard.section.ranking'), t('dashboard.section.stats')]}
          >
            {[<VisitsPage key="v" />, <FavoritesPage key="f" />, <RankingPage key="r" />, <StatsPage key="s" />]}
          </Pager>
        </View>
      </Screen>
    </View>
  );
}
