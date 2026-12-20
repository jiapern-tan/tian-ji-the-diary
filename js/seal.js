// 朱砂印章（SVG）。四个字按印章习惯排：右列从上到下，再左列从上到下。
// 白文 = 红底白字；朱文 = 红框红字；round = 圆印。

let n = 0;
const POS = {
  square: [[71, 30], [71, 71], [29, 30], [29, 71]],
  round: [[64, 36], [64, 65], [36, 36], [36, 65]],
};

export function sealSVG(text, style = 'baiwen', cls = '') {
  const id = 'sf' + (++n);
  const seed = (n * 7) % 97;
  const ch = [...text].slice(0, 4);
  const round = style === 'round';
  const pos = round ? POS.round : POS.square;
  const fs = round ? 25 : 37;
  const shape = round
    ? `<circle class="bg" cx="50" cy="50" r="45"/>`
    : `<rect class="bg" x="5" y="5" width="90" height="90" rx="6"/>`;
  const label = ch.length === 4 ? ch[0] + ch[1] + ch[2] + ch[3] : text;
  return `<svg class="seal ${style} ${cls}" viewBox="0 0 100 100" role="img" aria-label="印章：${label}">
<defs><filter id="${id}" x="-6%" y="-6%" width="112%" height="112%">
<feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="${seed}" result="n"/>
<feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" result="d"/>
<feTurbulence type="fractalNoise" baseFrequency="0.22" numOctaves="3" seed="${seed + 5}" result="s"/>
<feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 2.2" result="m"/>
<feComposite in="d" in2="m" operator="in"/>
</filter></defs>
<g filter="url(#${id})">${shape}${round ? '<circle class="ring" cx="50" cy="50" r="39"/>' : ''}
${ch.map((c, i) => `<text class="tx" x="${pos[i][0]}" y="${pos[i][1]}" font-size="${fs}">${c}</text>`).join('')}
</g></svg>`;
}
