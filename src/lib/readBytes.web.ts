/** Sul web l'uscita di ImageManipulator è un indirizzo blob:/data: leggibile con fetch (expo-file-system non c'è sul web). */
export async function readBytes(uri: string): Promise<ArrayBuffer> {
  const res = await fetch(uri);
  return res.arrayBuffer();
}
