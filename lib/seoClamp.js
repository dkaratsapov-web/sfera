// Аккуратное приведение SEO title (<= 65) и description (<= 158) без обрыва слов.
export function clampDesc(raw, max = 158) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  // Предпочитаем границу предложения, если она не короче 95 символов
  const lastDot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (lastDot >= 95) return cut.slice(0, lastDot + 1).trim();
  const lastSpace = cut.lastIndexOf(' ');
  const base = (lastSpace > 80 ? cut.slice(0, lastSpace) : cut).replace(/[,:;\-—\s]+$/, '');
  return base + '.';
}

export function clampTitle(raw, max = 65) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const suffix = ' — СФЕРА';
  const body = s
    .replace(/\s*[—·-]\s*(?:СФЕРА|Сфера|«Сфера»|кейс «Сферы»)\s*$/u, '')
    .replace(/\s+под ключ\b/gi, '');
  if ((body + suffix).length <= max) return body + suffix;
  const budget = max - suffix.length;
  const cut = body.slice(0, budget);
  const lastSpace = cut.lastIndexOf(' ');
  const trimmed = (lastSpace > 24 ? cut.slice(0, lastSpace) : cut).replace(/[,:;\-—\s]+$/, '');
  return trimmed + suffix;
}
