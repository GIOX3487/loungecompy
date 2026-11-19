const EUR_PRICE_RE = /€\s?(\d+(?:[.,]\d+)?)/;

/**
 * Parse a free-text Italian price description into a numeric euro amount.
 * Takes the first "€<amount>" occurrence; comma decimals are normalised to dots.
 * Returns the original text as `note` whenever text is present.
 *
 * @param {string | null} text
 * @returns {{ costEur: number | null, note: string | null }}
 */
export function parseDirectPrice(text) {
  if (text === null || text === undefined) {
    return { costEur: null, note: null };
  }
  const trimmed = String(text).trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'n.d.') {
    return { costEur: null, note: null };
  }

  const match = EUR_PRICE_RE.exec(trimmed);
  const costEur = match ? Number(match[1].replace(',', '.')) : null;
  return { costEur, note: String(text) };
}
