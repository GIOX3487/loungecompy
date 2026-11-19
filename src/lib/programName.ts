import type { TFunction } from 'i18next';
import type { Program } from '@/domain/types';

/** Nome da mostrare: le carte personalizzate («Altra carta») non hanno un nome fisso, lo compone la lingua. */
export function programName(p: Program, t: TFunction): string {
  if (p.name) return p.name;
  return t('wallet.custom.name', { network: p.network ? t(`wallet.network.${p.network}`) : '' });
}
