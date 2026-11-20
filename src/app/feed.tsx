import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ForYouPage, HereNowPage, WeeklyRankingPage } from '@/components/feed/FeedPages';
import { Pager } from '@/components/Pager';
import { TopBar } from '@/components/TopBar';
import { Screen, Text } from '@/components/ui';
import { colors, space } from '@/theme/tokens';

/** Feed: «Per te» (notizie, voti dal vivo, classifica), «Qui ora» (solo in aeroporto), «Classifica». */
export default function FeedScreen() {
  const { t } = useTranslation();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar backLabel={t('nav.back')} />
      <Screen>
        <View style={{ marginTop: space.sm, gap: space.lg }}>
          <Text variant="title" accessibilityRole="header">
            {t('feed.title')}
          </Text>
          <Pager labels={[t('feed.tab.forYou'), t('feed.tab.here'), t('feed.tab.ranking')]}>
            {[<ForYouPage key="f" />, <HereNowPage key="h" />, <WeeklyRankingPage key="r" />]}
          </Pager>
        </View>
      </Screen>
    </View>
  );
}
