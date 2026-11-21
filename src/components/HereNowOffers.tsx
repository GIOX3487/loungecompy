import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Airport } from '@/domain/types';
import { space } from '@/theme/tokens';
import { PartnerSlot } from './PartnerSlot';
import { SectionTitle, Text } from './ui';

/** «Qui ora»: spazi per chi è in aeroporto (pass nelle fasce vuote, Travel Tips). Si mostra solo a chi è vicino allo scalo. */
export function HereNowOffers({ airport, title = true }: { airport: Airport; title?: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: space.md }}>
      {title && (
        <View style={{ gap: 2 }}>
          <SectionTitle>{t('here.title', { city: airport.city })}</SectionTitle>
          <Text variant="caption" muted style={{ marginTop: space.sm }}>
            {t('here.note')}
          </Text>
        </View>
      )}
      <PartnerSlot slot="offpeak" where={airport.iata} />
      <PartnerSlot slot="tips" where={airport.iata} />
    </View>
  );
}
