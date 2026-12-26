// でんしゃの え（SVG）。形（sh）ごとに かきわける。試作品と 同じ え。
// flip=true で 左むきに する（あいての でんしゃ）。

export function trainSVG(t, flip = false) {
  const c = t.c1, s = t.c2 === t.c1 ? '#ffd23f' : t.c2;
  const win = (x0, n, y = 34, w = 18, g = 8) => Array.from({length: n}, (_, i) =>
    `<rect x="${x0 + i * (w + g)}" y="${y}" width="${w}" height="14" rx="3" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/>`).join('');
  const wh = (xs, r = 8, col = '#333') => xs.map(x =>
    `<circle cx="${x}" cy="76" r="${r}" fill="${col}" stroke="#111" stroke-width="2"/><circle cx="${x}" cy="76" r="${r / 3}" fill="#bbb"/>`).join('');
  const panto = x => `<path d="M${x - 12} 20 L${x} 6 L${x + 12} 20 M${x - 16} 6 H${x + 16}" stroke="#333" stroke-width="3" fill="none"/>`;
  let b = '';
  switch (t.sh) {
    case 'tram':
      b = panto(120) + `<rect x="60" y="20" width="120" height="52" rx="16" fill="${c}" stroke="#14213a" stroke-width="3"/><rect x="60" y="56" width="120" height="8" fill="${s}"/>${win(72, 4)}` + wh([88, 152]);
      break;
    case 'sl':
      b = `<rect x="40" y="12" width="14" height="22" fill="#222"/><rect x="34" y="8" width="26" height="8" rx="2" fill="#222"/><rect x="24" y="34" width="120" height="34" rx="16" fill="#2a2a2a" stroke="#000" stroke-width="3"/><rect x="140" y="18" width="70" height="52" rx="4" fill="${c}" stroke="#14213a" stroke-width="3"/><rect x="156" y="28" width="38" height="16" rx="3" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/><rect x="24" y="58" width="186" height="5" fill="${s}"/>` + wh([60, 100], 12, '#c0392b') + wh([178], 9);
      break;
    case 'freight':
      b = `<rect x="14" y="26" width="64" height="44" rx="6" fill="${c}" stroke="#14213a" stroke-width="3"/><rect x="22" y="34" width="22" height="14" rx="3" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/>${panto(46)}<rect x="84" y="30" width="66" height="40" fill="${s}" stroke="#14213a" stroke-width="3"/><rect x="156" y="30" width="66" height="40" fill="#8a96a8" stroke="#14213a" stroke-width="3"/>` + wh([30, 62, 100, 134, 172, 206], 7);
      break;
    case 'ltd':
      b = panto(110) + `<path d="M22 20 H170 Q222 30 226 70 H22Z" fill="${c}" stroke="#14213a" stroke-width="3"/><rect x="22" y="54" width="200" height="7" fill="${s}"/>${win(34, 5)}<path d="M180 28 Q206 34 212 48 H184Z" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/>` + wh([50, 80, 160, 190]);
      break;
    case 'bullet':
      b = `<path d="M10 24 H140 Q200 26 234 66 Q236 70 228 70 H10Z" fill="#f4f6fa" stroke="#14213a" stroke-width="3"/><path d="M10 52 H170 Q210 54 232 66 H10Z" fill="${c}"/><path d="M160 30 Q190 34 204 48 H168Z" fill="#14213a"/>${win(22, 6, 32, 14, 6)}` + wh([36, 62, 130, 156], 7);
      break;
    case 'van':
      b = `<path d="M18 70 V44 Q20 26 46 22 H170 Q196 24 214 46 L224 54 V70Z" fill="${c}" stroke="#14213a" stroke-width="3"/><path d="M52 30 H112 V48 H44Z M120 30 H166 Q186 32 200 48 H120Z" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/><rect x="212" y="54" width="12" height="6" fill="#ffd23f"/><path d="M24 58 H210" stroke="#fff" stroke-opacity=".45" stroke-width="4"/>` + wh([62, 180], 13, '#222');
      break;
    case 'hatch':
      b = `<path d="M24 70 V50 Q26 40 50 36 L84 20 H150 Q170 22 196 40 L218 48 V70Z" fill="${c}" stroke="#14213a" stroke-width="3"/><path d="M90 26 H126 V44 H66Z M134 26 H150 Q164 28 182 44 H134Z" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/><rect x="206" y="52" width="12" height="6" fill="#ffd23f"/><path d="M30 58 H204" stroke="#fff" stroke-opacity=".45" stroke-width="4"/>` + wh([66, 176], 13, '#222');
      break;
    case 'police': // パトカー：下が くろ、上が しろ、やねに あかい ランプ
      b = `<rect x="96" y="10" width="44" height="9" rx="3" fill="#e8413c" stroke="#14213a" stroke-width="2"/><rect x="114" y="10" width="8" height="9" fill="#ffd23f"/>` +
        `<path d="M14 70 V50 Q16 42 40 40 L78 22 H156 Q172 24 194 40 L222 46 Q228 50 228 58 V70Z" fill="#f4f6fa" stroke="#14213a" stroke-width="3"/>` +
        `<path d="M14 56 H228 V70 H14Z" fill="${c}"/><path d="M14 70 V50 Q16 42 40 40 L78 22 H156 Q172 24 194 40 L222 46 Q228 50 228 58 V70Z" fill="none" stroke="#14213a" stroke-width="3"/>` +
        `<path d="M84 28 H114 V40 H62Z M122 28 H154 Q166 30 182 40 H122Z" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/><rect x="216" y="48" width="10" height="5" fill="#ffd23f"/>` + wh([60, 186], 13, '#222');
      break;
    case 'ambulance': // きゅうきゅうしゃ：しろい たかい くるま、あかい おび と ランプ
      b = `<rect x="40" y="6" width="20" height="9" rx="3" fill="#e8413c" stroke="#14213a" stroke-width="2"/><rect x="150" y="6" width="20" height="9" rx="3" fill="#e8413c" stroke="#14213a" stroke-width="2"/>` +
        `<path d="M14 70 V18 Q14 14 20 14 H176 Q186 14 194 26 L212 46 Q226 50 226 58 V70Z" fill="${c}" stroke="#14213a" stroke-width="3"/>` +
        `<rect x="15" y="50" width="210" height="9" fill="${s}"/><path d="M180 22 Q186 22 190 28 L204 44 H180Z" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/>` +
        `<rect x="30" y="24" width="30" height="16" rx="3" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/><rect x="70" y="24" width="30" height="16" rx="3" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/>` +
        `<rect x="216" y="50" width="10" height="5" fill="#ffd23f"/>` + wh([56, 186], 13, '#222');
      break;
    case 'camper': // キャンピングカー：うんてんせきの 上まで はりだした しろい へや、オレンジの おび
      b = `<path d="M14 70 V14 Q14 8 20 8 H196 Q206 8 206 18 V30 Q206 35 200 35 H184 L204 52 L222 56 Q228 58 228 64 V70Z" fill="${c}" stroke="#14213a" stroke-width="3" stroke-linejoin="round"/>` +
        `<path d="M15 50 H172 V57 H15Z" fill="${s}"/><path d="M15 60 H172 V64 H15Z" fill="#8a5a3c"/>` +
        `<path d="M176 38 H183 L198 52 H176Z" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/><rect x="176" y="14" width="22" height="13" rx="3" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/>` +
        `<rect x="30" y="20" width="34" height="20" rx="4" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/><path d="M31 21 H42 Q41 32 31 36Z M63 21 H52 Q53 32 63 36Z" fill="#ffd23f"/>` +
        `<rect x="76" y="20" width="34" height="20" rx="4" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/><path d="M77 21 H88 Q87 32 77 36Z M109 21 H98 Q99 32 109 36Z" fill="#ffd23f"/>` +
        `<rect x="126" y="18" width="26" height="51" rx="3" fill="#fff" stroke="#14213a" stroke-width="2"/><rect x="131" y="23" width="16" height="14" rx="2" fill="#cfe9ff" stroke="#14213a" stroke-width="1.5"/><circle cx="131" cy="48" r="2" fill="#14213a"/>` +
        `<rect x="217" y="57" width="10" height="6" fill="#ffd23f"/>` + wh([52, 194], 13, '#222');
      break;
    default: // box（つうきん でんしゃ）
      b = panto(70) + panto(170) + `<rect x="16" y="20" width="208" height="52" rx="8" fill="${c}" stroke="#14213a" stroke-width="3"/><rect x="16" y="54" width="208" height="8" fill="${s}"/>${win(28, 7, 30, 16, 12)}<rect x="196" y="28" width="20" height="26" rx="3" fill="#cfe9ff" stroke="#14213a" stroke-width="2"/>` + wh([44, 74, 166, 196]);
  }
  const ground = t.car
    ? '<rect x="0" y="86" width="240" height="6" fill="#555"/><path d="M10 89 H230" stroke="#fff" stroke-width="1.5" stroke-dasharray="14 10"/>'
    : '<rect x="0" y="85" width="240" height="4" fill="#888"/>';
  return `<svg class="tsvg" viewBox="0 0 240 92" role="img" aria-label="${t.name}">${ground}<g${flip ? ' transform="translate(240 0) scale(-1 1)"' : ''}>${b}</g></svg>`;
}

// まえから 見た え（かんたんモードで むこうから くる とき）。back=true で うしろから（じぶんが はしる とき）
export function frontSVG(t, back = false) {
  const L = '#14213a', c = t.sh === 'bullet' ? '#f4f6fa' : t.c1, s = t.c2 === t.c1 ? '#ffd23f' : t.c2;
  const glass = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#cfe9ff" stroke="${L}" stroke-width="3"/>`;
  const lights = y => [24, 96].map(x => `<circle cx="${x}" cy="${y}" r="7" fill="${back ? '#ff4b3e' : '#fff3a0'}" stroke="${L}" stroke-width="2.5"/>`).join('');
  const wheels = [16, 86].map(x => `<rect x="${x}" y="86" width="18" height="20" rx="5" fill="#222"/>`).join('');
  const lamp = (x, w) => `<rect x="${x}" y="2" width="${w}" height="11" rx="4" fill="#e8413c" stroke="${L}" stroke-width="2.5"/>`;
  const box = (y, rx, col) => `<rect x="10" y="${y}" width="100" height="${96 - y}" rx="${rx}" fill="${col}" stroke="${L}" stroke-width="4"/>`;
  const plate = y => `<rect x="45" y="${y}" width="30" height="13" rx="2" fill="#fff" stroke="${L}" stroke-width="2"/>`;
  const face = back ? plate(74) : `<path d="M46 80 H74" stroke="${L}" stroke-width="5" stroke-linecap="round"/>`;
  let b;
  if (t.sh === 'camper') b = wheels + box(4, 10, c) + glass(36, 12, 48, 16) + glass(20, 42, 80, 20) + `<rect x="12" y="32" width="96" height="6" fill="${s}"/>` + lights(76) + face;
  else if (t.sh === 'ambulance') b = lamp(20, 22) + lamp(78, 22) + wheels + box(12, 12, c) + glass(20, 24, 80, 28) + `<rect x="12" y="57" width="96" height="9" fill="${s}"/>` + lights(78) + face;
  else if (t.sh === 'sl') b = `<rect x="50" y="2" width="20" height="16" fill="#222"/>` + wheels + `<circle cx="60" cy="54" r="38" fill="${c}" stroke="#000" stroke-width="4"/><circle cx="60" cy="54" r="24" fill="#444" stroke="${s}" stroke-width="4"/><circle cx="60" cy="24" r="7" fill="#fff3a0"/><rect x="12" y="84" width="96" height="10" rx="3" fill="${s}"/>`;
  else if (t.sh === 'bullet') b = `<path d="M10 96 V60 Q14 10 60 10 Q106 10 110 60 V96Z" fill="${c}" stroke="${L}" stroke-width="4"/><path d="M12 72 H108 V94 H12Z" fill="${t.c1}"/><path d="M32 40 Q60 14 88 40 L82 52 H38Z" fill="${L}"/>` + lights(64) + face;
  else if (t.car) b = (t.sh === 'police' ? lamp(38, 44) : '') + wheels + `<path d="M10 92 V60 Q10 50 20 48 L30 18 Q32 12 40 12 H80 Q88 12 90 18 L100 48 Q110 50 110 60 V92Z" fill="${t.sh === 'police' ? s : c}" stroke="${L}" stroke-width="4" stroke-linejoin="round"/>` +
    (t.sh === 'police' ? `<rect x="12" y="66" width="96" height="24" fill="${c}"/>` : '') + `<path d="M37 21 H83 L91 46 H29Z" fill="#cfe9ff" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>` + lights(62) +
    (back ? plate(72) : `<path d="M46 78 H74" stroke="${t.sh === 'police' ? '#fff' : L}" stroke-width="5" stroke-linecap="round"/>`);
  else b = box(10, 14, c) + glass(20, 20, 80, 30) + `<rect x="12" y="58" width="96" height="9" fill="${s}"/>` + lights(78) + face;
  return `<svg class="tsvg" xmlns="http://www.w3.org/2000/svg" width="240" height="216" viewBox="0 0 120 108" role="img" aria-label="${t.name}">${b}</svg>`;
}
