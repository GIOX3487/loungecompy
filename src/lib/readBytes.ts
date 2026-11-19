import { File } from 'expo-file-system';

/** Legge un file locale (uscita di ImageManipulator) come byte, su iOS/Android. */
export async function readBytes(uri: string): Promise<ArrayBuffer> {
  return new File(uri).arrayBuffer();
}
