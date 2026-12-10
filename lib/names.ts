/** Mots qui désignent un taxi ou une marque de voiture : ce n'est pas un nom de personne. */
const CAR_WORDS = new Set([
  "taxi", "taxis", "taxie", "takxi", "probox", "propox", "bropox", "brobox", "crown", "pred", "predator", "predo", "kia", "toyota",
  "hyundai", "nissan", "honda", "suzuki", "mazda", "voiture", "auto", "sedan", "corolla", "vitz", "fielder", "avensis", "camry",
  "premio", "allion", "noah", "hiace", "succeed", "platz", "yaris", "rav4", "pickup",
]);

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Un nom qui ressemble à un e-mail, à un numéro, ou qui ne contient que des mots de taxi ou de voiture. */
export function badName(n: string): boolean {
  if (/@/.test(n) || (n.match(/\d/g) ?? []).length >= 4) return true;
  const tokens = strip(n).split(/[^a-z]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => CAR_WORDS.has(t));
}
