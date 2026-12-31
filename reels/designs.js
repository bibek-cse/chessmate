// Shared by the Node picker and the browser renderer.
// Light and dark squares, coordinate ink, frame, table, highlight.
export const boards = {
  slate:   [0xc3cad6,0x3d5479,'#33456a',0x182741,0x0b111c,'#ffd16a'],
  emerald: [0xc9d7bc,0x26634b,'#174131',0x143b30,0x071e19,'#ffd678'],
  walnut:  [0xe6cc9f,0x80472c,'#582910',0x462112,0x22130f,'#ffce86'],
  violet:  [0xd9cbeb,0x664195,'#422061',0x36204e,0x190f2b,'#e4bcff'],
  garnet:  [0xf0d0bf,0x8b3046,'#631c30',0x491327,0x270e18,'#ffbe94'],
  lagoon:  [0xbfe8e3,0x087887,'#03434c',0x073b46,0x061e26,'#79ffeb'],
  graphite:[0xd5d6d4,0x515458,'#303235',0x22242b,0x101115,'#e7ecff'],
  cobalt:  [0xcadffa,0x274caa,'#173376',0x152969,0x081434,'#91ddff'],
  honey:   [0xffe4a7,0x97601a,'#603800',0x512f0b,0x281805,'#ffe797'],
  olive:   [0xe3e0c0,0x616b32,'#393f15',0x2e3618,0x141a0d,'#dafa92']
};
// White, black, roughness, metalness, flat white and black.
export const sets = {
  classic: [0xecd9b0,0x191b1e,.35,.06,'#fff7df','#18191b'],
  prism:   [0xe2faff,0x102957,.26,.34,'#e0faff','#112851'],
  regency: [0xffda89,0x50122a,.28,.25,'#ffe3a0','#500e25'],
  studio:  [0xfffafa,0x103b34,.56,.02,'#ffffff','#07332d']
};

export function chooseDesign(log, random) {
  const recent = log.slice(-20);
  const available = (table, key, n) => Object.keys(table).filter(
    name => !recent.slice(-n).some(row => row[key] === name));
  const choices = available(boards, 'look', 6).flatMap(look =>
    available(sets, 'pieceSet', 2).map(pieceSet => ({look, pieceSet})));
  // Prefer the combination that has gone unused longest. Randomize ties.
  const ages = choices.map(c => recent.findLastIndex(row =>
    row.look === c.look && row.pieceSet === c.pieceSet));
  const oldest = Math.min(...ages);
  const pool = choices.filter((_, i) => ages[i] === oldest);
  return pool[Math.floor(random() * pool.length)];
}
