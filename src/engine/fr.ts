/** Nombre en toutes lettres (orthographe traditionnelle, 0 à 99), pour les gravures. */
export function enLettres(n: number): string {
  const u = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf']
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n)
  if (n < 20) return u[n]
  const t = Math.floor(n / 10)
  const r = n % 10
  const tens = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt']
  // 70 et 90 se forment sur 60 + 10… et 80 + 10…
  if (t === 7 || t === 9) return tens[t] + (t === 7 && r === 1 ? ' et ' : '-') + u[10 + r]
  if (r === 0) return t === 8 ? 'quatre-vingts' : tens[t]
  if (r === 1 && t !== 8) return `${tens[t]} et un`
  return `${tens[t]}-${u[r]}`
}
