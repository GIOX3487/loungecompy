/** Sul web l'uscita di ImageManipulator è un indirizzo blob:/data: leggibile con fetch (expo-file-system non c'è sul web). */
export async function readBytes(uri: string): Promise<ArrayBuffer> {
  const res = await fetch(uri);
  if (!res.ok) throw new Error('read-failed');
  const bytes = await res.arrayBuffer();
  if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
  return bytes;
}
