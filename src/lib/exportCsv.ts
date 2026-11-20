import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** iOS/Android: scrive il CSV in un file temporaneo e apre il foglio di condivisione di sistema. Ritorna false se non riesce. */
export async function exportCsv(csv: string, fileName: string, dialogTitle: string): Promise<boolean> {
  try {
    if (!(await Sharing.isAvailableAsync())) return false;
    const file = new File(Paths.cache, fileName);
    if (file.exists) file.delete();
    file.create();
    file.write(csv);
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle });
    return true;
  } catch {
    return false;
  }
}
