/**
 * Spazi partner (pass in app, fasce vuote, Travel Tips, carte in evidenza, offerte speciali).
 * Finché non c'è un partner firmato, ogni spazio mostra un segnaposto etichettato «Esempio» che dice ai brand
 * «sarete qui». Nessun brand reale, nessun prezzo reale: solo la forma dello spazio.
 */
export const SHOW_PARTNER_SLOTS = true;

/** Contatto commerciale degli spazi partner (lo stesso indicato come titolare nella privacy). */
export const PARTNER_EMAIL = 'leonenicola10@gmail.com';

export type PartnerSlotId = 'featured' | 'deal' | 'pass' | 'offpeak' | 'tips' | 'card';

export const partnerMailto = (slot: PartnerSlotId, where?: string): string =>
  `mailto:${PARTNER_EMAIL}?subject=${encodeURIComponent(`LoungeCompy partner · ${slot}${where ? ` · ${where}` : ''}`)}`;
