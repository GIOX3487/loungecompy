/** Web: scarica il CSV come file (Blob + link temporaneo). Ritorna false se il browser non può. */
export async function exportCsv(csv: string, fileName: string, _dialogTitle: string): Promise<boolean> {
  try {
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
