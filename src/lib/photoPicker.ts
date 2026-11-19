import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { acceptEncoding, detectImageType, planResize, QUALITY_STEPS } from '@/domain/photos';
import { readBytes } from './readBytes';

/**
 * Sceglie una foto (galleria su iOS/Android, selettore file sul web) e la prepara per il caricamento:
 * - tipo ammesso: jpeg/png/webp (altrimenti Error('type'));
 * - lato lungo ≤ 1600 px, JPEG qualità 0,8 (poi 0,65 e 0,5 se supera 1,5 MB; oltre 3 MB dopo l'ultimo tentativo = Error('tooLarge'));
 * - PRIVACY: la foto viene RICODIFICATA da zero (ImageManipulator: bitmap → nuovo JPEG), quindi EXIF e posizione GPS dell'originale
 *   non arrivano mai al file caricato. Il picker non chiede i metadati (`exif: false`).
 * Restituisce null se l'utente annulla. Nessuna chiamata al server.
 */
export async function pickPhoto(): Promise<ArrayBuffer | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    allowsMultipleSelection: false,
    quality: 1,
    exif: false,
    // iOS: HEIC → JPEG compatibile, così il tipo è sempre uno di quelli ammessi
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (res.canceled || res.assets.length === 0) return null;
  const asset = res.assets[0];
  if (detectImageType(asset.mimeType, asset.fileName ?? asset.uri) === null) throw new Error('type');

  const plan = planResize(asset.width, asset.height);
  let last: ArrayBuffer | null = null;
  for (let i = 0; i < QUALITY_STEPS.length; i++) {
    const ctx = ImageManipulator.manipulate(asset.uri);
    if (plan) ctx.resize(plan);
    const rendered = await ctx.renderAsync();
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY_STEPS[i] });
    const bytes = await readBytes(saved.uri);
    const verdict = acceptEncoding(bytes.byteLength, i === QUALITY_STEPS.length - 1);
    if (verdict === 'accept') return bytes;
    if (verdict === 'reject') throw new Error('tooLarge');
    last = bytes;
  }
  if (last) throw new Error('tooLarge');
  throw new Error('generic');
}
