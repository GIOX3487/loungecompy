import { Share, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import type { ShareCardData, ShareOutcome } from './shareTypes';

/**
 * iOS/Android: la scheda (vista React Native) diventa un PNG con react-native-view-shot e si apre il foglio di condivisione
 * con expo-sharing (Instagram, LinkedIn…). Se l'immagine non si può creare o condividere, si ripiega sul testo con il link.
 */
export async function shareRatingCard(args: {
  cardRef: RefObject<ComponentRef<typeof View> | null>;
  data: ShareCardData;
  message: string;
  fileName: string;
  dialogTitle: string;
}): Promise<ShareOutcome> {
  try {
    if (args.cardRef.current && (await Sharing.isAvailableAsync())) {
      const uri = await captureRef(args.cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: args.dialogTitle });
      return 'shared';
    }
  } catch {
    // ripiego sul testo
  }
  try {
    const res = await Share.share({ message: args.message });
    return res.action === Share.dismissedAction ? 'cancelled' : 'shared';
  } catch {
    return 'failed';
  }
}
