// 星次元 · 程序化插画与音频素材生成
// 所有商品图、活动 Banner、吉祥物与演示音频都在本地生成，离线可用。

const INK = '#2B2350';

export const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const sparkle = (x, y, s, fill = '#fff', opacity = 1) =>
  `<path d="M ${x} ${y - s} Q ${x} ${y} ${x + s} ${y} Q ${x} ${y} ${x} ${y + s} Q ${x} ${y} ${x - s} ${y} Q ${x} ${y} ${x} ${y - s} Z" fill="${fill}" opacity="${opacity}"/>`;

const dotPattern = (id, color = '#fff', opacity = 0.45, size = 24) => `
  <pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">
    <circle cx="${size * 0.25}" cy="${size * 0.25}" r="${size * 0.18}" fill="${color}" opacity="${opacity}"/>
  </pattern>`;

const kawaiiEyes = (cx, cy, gap = 58, rx = 15, ry = 19) => `
  <ellipse cx="${cx - gap / 2}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${INK}"/>
  <ellipse cx="${cx + gap / 2}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${INK}"/>
  <circle cx="${cx - gap / 2 + 5}" cy="${cy - 7}" r="${rx * 0.36}" fill="#fff"/>
  <circle cx="${cx + gap / 2 + 5}" cy="${cy - 7}" r="${rx * 0.36}" fill="#fff"/>`;

const blush = (cx, cy, gap = 96, color = '#FF8FB8', opacity = 0.75) => `
  <ellipse cx="${cx - gap / 2}" cy="${cy}" rx="20" ry="11" fill="${color}" opacity="${opacity}"/>
  <ellipse cx="${cx + gap / 2}" cy="${cy}" rx="20" ry="11" fill="${color}" opacity="${opacity}"/>`;

const wrap = (inner, w = 800, h = 800) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`;

function bg(id, c1, c2, c3 = '#fff') {
  return `
  <defs>
    <linearGradient id="bg${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
    </linearGradient>
    ${dotPattern('dots' + id, '#ffffff', 0.55, 24)}
  </defs>
  <rect width="800" height="800" fill="url(#bg${id})"/>
  <circle cx="660" cy="140" r="210" fill="${c3}" opacity=".32"/>
  <circle cx="660" cy="140" r="210" fill="url(#dots${id})"/>
  <circle cx="110" cy="690" r="150" fill="${c3}" opacity=".22"/>
  <circle cx="400" cy="760" r="220" fill="${c3}" opacity=".18"/>`;
}

function deco(theme = 'pink') {
  const colors = {
    pink: ['#FF6FA5', '#FFC857', '#fff'],
    blue: ['#27B8F5', '#FFC857', '#fff'],
    mint: ['#35C99B', '#FFC857', '#fff'],
    violet: ['#8B6BFF', '#FFC857', '#FFD1E8'],
    yellow: ['#FFB020', '#FF6FA5', '#fff'],
    orange: ['#FF8A4C', '#6B4EFF', '#fff'],
  }[theme] || ['#FF6FA5', '#FFC857', '#fff'];
  return `
    ${sparkle(125, 150, 26, colors[0], 0.9)}
    ${sparkle(685, 600, 20, colors[1], 0.9)}
    ${sparkle(90, 380, 14, colors[2], 0.9)}
    ${sparkle(705, 320, 13, colors[2], 0.8)}
    <circle cx="160" cy="245" r="8" fill="${colors[1]}" opacity=".8"/>
    <circle cx="640" cy="690" r="7" fill="${colors[0]}" opacity=".7"/>`;
}

/* ---------------------------- 商品插画 ---------------------------- */

export function productArt(kind) {
  switch (kind) {
    case 'plush':
      return wrap(`
        ${bg('plush', '#FFE9F3', '#FFD3E4', '#fff')}
        ${deco('pink')}
        <ellipse cx="400" cy="670" rx="200" ry="30" fill="#D9568C" opacity=".18"/>
        <g stroke="${INK}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">
          <path d="M330 325 L300 225 Q296 205 315 212 L410 268 Z" fill="#FFD86B"/>
          <path d="M470 325 L500 225 Q504 205 485 212 L390 268 Z" fill="#FFD86B"/>
          <path d="M400 250 L508 318 Q548 344 540 398 L518 520 Q506 592 438 626 L400 644 L362 626 Q294 592 282 520 L260 398 Q252 344 292 318 Z" fill="#FFD86B"/>
          <path d="M300 300 Q310 250 360 278 Q390 292 400 300 Q410 292 440 278 Q490 250 500 300 Q480 350 400 350 Q320 350 300 300 Z" fill="#FFE9A8" opacity=".7" stroke="none"/>
          <ellipse cx="290" cy="490" rx="36" ry="52" fill="#FFC857" transform="rotate(24 290 490)"/>
          <ellipse cx="510" cy="490" rx="36" ry="52" fill="#FFC857" transform="rotate(-24 510 490)"/>
          <ellipse cx="342" cy="632" rx="46" ry="28" fill="#FFB84D"/>
          <ellipse cx="458" cy="632" rx="46" ry="28" fill="#FFB84D"/>
        </g>
        <path d="M292 352 Q400 386 508 352" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="3 16" stroke-linecap="round" opacity=".9"/>
        ${kawaiiEyes(400, 450, 84, 17, 22)}
        ${blush(400, 494, 150, '#FF7FA8', 0.8)}
        <path d="M380 498 Q390 512 400 500 Q410 512 420 498" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
        <path d="M400 548 L410 556 L400 564 L390 556 Z" fill="#FF6FA5" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
        ${sparkle(600, 430, 22, '#fff', 0.95)}
        ${sparkle(200, 440, 16, '#fff', 0.9)}
        <path d="M588 210 C588 188 618 188 618 210 C618 228 588 240 588 210 Z" fill="#FF6FA5" opacity=".8"/>
        <path d="M170 560 C170 544 194 544 194 560 C194 574 170 584 170 560 Z" fill="#fff" opacity=".9"/>
      `);

    case 'mug':
      return wrap(`
        ${bg('mug', '#E7F7FF', '#C9ECFF', '#fff')}
        ${deco('blue')}
        <ellipse cx="400" cy="668" rx="230" ry="30" fill="#2B7BB9" opacity=".16"/>
        <g stroke="${INK}" stroke-width="11" stroke-linejoin="round" stroke-linecap="round">
          <path d="M300 310 L270 220 Q268 202 286 210 L372 268 Z" fill="#FFFDF8"/>
          <path d="M500 310 L530 220 Q532 202 514 210 L428 268 Z" fill="#FFFDF8"/>
          <path d="M372 290 L372 268 M428 290 L428 268" stroke-width="0"/>
          <path d="M262 360 Q262 280 400 280 Q538 280 538 360 L538 520 Q538 628 400 628 Q262 628 262 520 Z" fill="#FFFDF8"/>
          <path d="M538 420 Q620 402 632 480 Q640 556 538 566" fill="none" stroke="${INK}" stroke-width="36"/>
          <path d="M538 420 Q620 402 632 480 Q640 556 538 566" fill="none" stroke="#FFFDF8" stroke-width="16"/>
          <path d="M276 372 Q276 294 400 294 Q524 294 524 372" fill="none" stroke="#FFD86B" stroke-width="14"/>
          <path d="M262 610 Q330 666 470 666 Q530 666 560 636" fill="#BFE9FF"/>
        </g>
        ${kawaiiEyes(400, 438, 92, 16, 21)}
        ${blush(400, 480, 158, '#FF9BBF', 0.8)}
        <path d="M388 484 Q400 498 412 484" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
        <path d="M292 540 Q400 566 508 540" fill="none" stroke="#27B8F5" stroke-width="8" stroke-linecap="round" opacity=".5"/>
        ${sparkle(470, 365, 14, '#FFC857')}
        <g fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".9">
          <path d="M330 230 Q306 198 332 172 Q356 148 334 118"/>
          <path d="M400 210 Q376 178 402 152 Q426 128 404 98"/>
          <path d="M470 230 Q446 198 472 172 Q496 148 474 118"/>
        </g>
        ${sparkle(190, 330, 18, '#FFC857', 0.9)}
      `);

    case 'notebook':
      return wrap(`
        ${bg('notebook', '#FFF0F6', '#FFDDEB', '#fff')}
        ${deco('pink')}
        <ellipse cx="400" cy="672" rx="210" ry="28" fill="#C2477E" opacity=".16"/>
        <g transform="rotate(-8 400 430)">
          <g stroke="${INK}" stroke-width="11" stroke-linejoin="round" stroke-linecap="round">
            <rect x="232" y="200" width="346" height="450" rx="30" fill="#FF8FB8"/>
            <rect x="232" y="200" width="58" height="450" rx="26" fill="#F06A9E"/>
            <rect x="560" y="222" width="34" height="406" rx="12" fill="#FFFDF8"/>
            <rect x="240" y="480" width="330" height="38" fill="#FFC857" stroke="none" opacity=".95"/>
            <path d="M250 498 H560" stroke="${INK}" stroke-width="6" stroke-dasharray="1 14" stroke-linecap="round" opacity=".55"/>
          </g>
          <g transform="translate(432 352)">
            ${[0, 72, 144, 216, 288].map((deg) => `<ellipse cx="0" cy="-44" rx="28" ry="42" fill="#FFF4F8" stroke="${INK}" stroke-width="8" transform="rotate(${deg})"/>`).join('')}
            <circle r="22" fill="#FFC857" stroke="${INK}" stroke-width="8"/>
          </g>
          ${kawaiiEyes(420, 512, 46, 10, 13)}
          <path d="M410 532 Q420 542 430 532" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
          <path d="M232 380 L196 360 L196 430 L232 420" fill="#FF6FA5" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
        </g>
        <g transform="rotate(24 570 590)" stroke="${INK}" stroke-width="9" stroke-linejoin="round">
          <rect x="548" y="380" width="42" height="250" rx="20" fill="#6B4EFF"/>
          <rect x="548" y="380" width="42" height="66" rx="20" fill="#FFC857"/>
          <path d="M569 626 L556 678 L569 664 L582 678 Z" fill="#FFFDF8"/>
        </g>
        ${sparkle(170, 300, 20, '#FF6FA5', 0.8)}
        ${sparkle(650, 300, 15, '#FFC857', 0.95)}
      `);

    case 'lamp':
      return wrap(`
        <defs>
          <linearGradient id="night" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#241A63"/><stop offset=".6" stop-color="#4B34B8"/><stop offset="1" stop-color="#7A5CFF"/>
          </linearGradient>
          <radialGradient id="glow" cx=".5" cy=".5" r=".5">
            <stop offset="0" stop-color="#FFF2A8" stop-opacity=".95"/><stop offset=".55" stop-color="#FFD86B" stop-opacity=".35"/><stop offset="1" stop-color="#FFD86B" stop-opacity="0"/>
          </radialGradient>
          ${dotPattern('dotslamp', '#fff', 0.16, 24)}
        </defs>
        <rect width="800" height="800" fill="url(#night)"/>
        <circle cx="650" cy="150" r="210" fill="url(#dotslamp)"/>
        ${sparkle(140, 160, 22, '#FFE88A')}
        ${sparkle(660, 250, 16, '#FFD1E8')}
        ${sparkle(120, 470, 13, '#fff', 0.8)}
        ${sparkle(700, 560, 20, '#FFE88A', 0.9)}
        ${sparkle(250, 110, 10, '#fff', 0.8)}
        <circle cx="400" cy="390" r="250" fill="url(#glow)"/>
        <ellipse cx="400" cy="668" rx="215" ry="30" fill="#0E0A2E" opacity=".45"/>
        <g stroke="#17123A" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">
          <path d="M400 214 C500 214 584 300 584 398 C584 492 510 562 420 560 C330 558 252 498 262 398 C272 296 314 214 400 214 Z" fill="#FFE57A" transform="rotate(-18 420 390)"/>
          <path d="M470 232 C536 262 570 330 562 402 C556 462 512 516 452 540 C500 480 516 400 496 332 C484 292 462 256 436 232 Z" fill="#FFC857" opacity=".55" stroke="none"/>
          <path d="M300 470 C250 452 220 500 250 552 C272 592 330 610 400 610 C470 610 528 592 550 552 C580 500 550 452 500 470 C460 484 430 500 400 500 C370 500 340 484 300 470 Z" fill="#FFFDF8"/>
          <path d="M300 470 C310 440 340 436 360 462 M500 470 C490 440 460 436 440 462" fill="none" stroke-width="8"/>
        </g>
        <path d="M330 430 Q346 450 362 430" fill="none" stroke="#17123A" stroke-width="9" stroke-linecap="round"/>
        <path d="M438 430 Q454 450 470 430" fill="none" stroke="#17123A" stroke-width="9" stroke-linecap="round"/>
        <ellipse cx="322" cy="462" rx="18" ry="10" fill="#FF9BBF" opacity=".75"/>
        <ellipse cx="478" cy="462" rx="18" ry="10" fill="#FF9BBF" opacity=".75"/>
        <path d="M392 458 Q400 468 408 458" fill="none" stroke="#17123A" stroke-width="7" stroke-linecap="round"/>
        <g fill="#FFE88A">
          <circle cx="190" cy="280" r="6"/><circle cx="620" cy="380" r="5"/><circle cx="610" cy="150" r="7"/>
          <circle cx="190" cy="590" r="5"/><circle cx="540" cy="660" r="6"/>
        </g>
      `);

    case 'snack':
      return wrap(`
        ${bg('snack', '#FFF6D9', '#FFE3A0', '#fff')}
        ${deco('yellow')}
        <ellipse cx="400" cy="670" rx="225" ry="30" fill="#C57B22" opacity=".18"/>
        <g stroke="${INK}" stroke-width="11" stroke-linejoin="round" stroke-linecap="round">
          <path d="M246 392 L554 392 L536 646 Q535 666 515 666 L285 666 Q265 666 264 646 Z" fill="#FF8E72"/>
          <path d="M246 392 L554 392 L548 470 L252 470 Z" fill="#FF6FA5"/>
          <path d="M322 396 L300 232 Q300 216 318 220 L430 370 Z" fill="#FFB84D"/>
          <path d="M478 396 L500 232 Q500 216 482 220 L370 370 Z" fill="#FFB84D"/>
          <path d="M246 392 L554 392" stroke-width="14"/>
        </g>
        <g>
          <circle cx="340" cy="370" r="56" fill="#FFF4C7" stroke="${INK}" stroke-width="10"/>
          <path d="M340 330 L350 354 L376 356 L356 373 L362 398 L340 385 L318 398 L324 373 L304 356 L330 354 Z" fill="#FFC857" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
          <circle cx="438" cy="350" r="48" fill="#FFB3D1" stroke="${INK}" stroke-width="10"/>
          <ellipse cx="438" cy="332" rx="28" ry="16" fill="#fff" opacity=".7" stroke="none"/>
          <path d="M492 380 L512 284 Q516 270 528 278 L554 300 L520 388 Z" fill="#8B6BFF" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
          <circle cx="514" cy="300" r="34" fill="#FF6FA5" stroke="${INK}" stroke-width="10"/>
        </g>
        <g transform="translate(400 548)">
          <path d="M-74 -36 L0 -70 L74 -36 L0 0 Z" fill="#FFE88A" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
          <path d="M-74 -36 L0 0 L0 62 L-74 24 Z" fill="#FFC857" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
          <path d="M74 -36 L0 0 L0 62 L74 24 Z" fill="#FFB020" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
          <path d="M-40 20 L-18 30 M-40 38 L-18 48" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
        </g>
        <g fill="#FF6FA5"><circle cx="190" cy="330" r="9"/><circle cx="620" cy="470" r="8"/></g>
        <g fill="#6B4EFF"><circle cx="220" cy="520" r="8"/><circle cx="610" cy="250" r="7"/></g>
        ${sparkle(600, 590, 20, '#fff', 0.9)}
      `);

    case 'tote':
      return wrap(`
        ${bg('tote', '#E9FBF3', '#C9F3E2', '#fff')}
        ${deco('mint')}
        <ellipse cx="400" cy="676" rx="205" ry="28" fill="#1C8B6A" opacity=".16"/>
        <g stroke="${INK}" stroke-width="11" stroke-linejoin="round" stroke-linecap="round" fill="none">
          <path d="M300 310 C300 160 500 160 500 310" stroke-width="34"/>
          <path d="M300 310 C300 160 500 160 500 310" stroke="#FFFDF4" stroke-width="14"/>
          <path d="M250 300 L550 300 Q568 300 570 320 L590 636 Q592 664 564 664 L236 664 Q208 664 210 636 L230 320 Q232 300 250 300 Z" fill="#FFFDF4"/>
        </g>
        <path d="M260 330 L248 636" stroke="#D8CDBA" stroke-width="5" stroke-dasharray="2 14" stroke-linecap="round"/>
        <path d="M540 330 L552 636" stroke="#D8CDBA" stroke-width="5" stroke-dasharray="2 14" stroke-linecap="round"/>
        <g transform="translate(400 482)">
          <circle r="104" fill="#FFE9F3" stroke="${INK}" stroke-width="9"/>
          <path d="M-34 -54 L-52 -92 Q-54 -102 -42 -98 L0 -66 Z" fill="#FFD86B" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
          <path d="M34 -54 L52 -92 Q54 -102 42 -98 L0 -66 Z" fill="#FFD86B" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
          <path d="M0 -70 Q56 -56 60 -8 Q62 48 0 72 Q-62 48 -60 -8 Q-56 -56 0 -70 Z" fill="#FFD86B" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
          <ellipse cx="-22" cy="-4" rx="9" ry="12" fill="${INK}"/><ellipse cx="22" cy="-4" rx="9" ry="12" fill="${INK}"/>
          <circle cx="-19" cy="-9" r="3.5" fill="#fff"/><circle cx="25" cy="-9" r="3.5" fill="#fff"/>
          <ellipse cx="-36" cy="18" rx="12" ry="7" fill="#FF7FA8" opacity=".8"/><ellipse cx="36" cy="18" rx="12" ry="7" fill="#FF7FA8" opacity=".8"/>
          <path d="M-9 20 Q0 30 9 20" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
        </g>
        <g transform="translate(540 360) rotate(18)">
          <ellipse cx="0" cy="-26" rx="18" ry="26" fill="#FF6FA5" stroke="${INK}" stroke-width="8"/>
          <ellipse cx="0" cy="-26" rx="18" ry="26" fill="#FFC857" stroke="${INK}" stroke-width="8" transform="rotate(72)"/>
          <ellipse cx="0" cy="-26" rx="18" ry="26" fill="#FF6FA5" stroke="${INK}" stroke-width="8" transform="rotate(144)"/>
          <ellipse cx="0" cy="-26" rx="18" ry="26" fill="#FFC857" stroke="${INK}" stroke-width="8" transform="rotate(216)"/>
          <ellipse cx="0" cy="-26" rx="18" ry="26" fill="#FF6FA5" stroke="${INK}" stroke-width="8" transform="rotate(288)"/>
          <circle r="13" fill="#fff" stroke="${INK}" stroke-width="7"/>
        </g>
        ${sparkle(190, 420, 20, '#35C99B', 0.9)}
        ${sparkle(630, 560, 16, '#FFC857', 0.95)}
      `);

    case 'mirror':
      return wrap(`
        ${bg('mirror', '#F4E9FF', '#E2D0FF', '#fff')}
        ${deco('violet')}
        <ellipse cx="400" cy="672" rx="190" ry="28" fill="#6B3FC4" opacity=".18"/>
        <g stroke="${INK}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">
          <path d="M400 600 C330 660 150 560 160 390 C166 280 270 250 340 300 C370 322 386 352 400 384 C414 352 430 322 460 300 C530 250 634 280 640 390 C650 560 470 660 400 600 Z" fill="url(#heartG)"/>
        </g>
        <defs>
          <linearGradient id="heartG" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#FFB6D4"/><stop offset="1" stop-color="#FF6FA5"/>
          </linearGradient>
          <radialGradient id="mirrorG" cx=".35" cy=".3" r=".8">
            <stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#DFF6FF"/><stop offset="1" stop-color="#A9DCFF"/>
          </radialGradient>
        </defs>
        <path d="M400 540 C352 580 234 520 232 400 C232 322 300 300 348 332 C372 348 388 374 400 404 C412 374 428 348 452 332 C500 300 568 322 568 400 C566 520 448 580 400 540 Z" fill="url(#mirrorG)" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
        <path d="M300 400 Q310 352 360 350" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" opacity=".9"/>
        <path d="M452 470 Q480 440 498 470" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".8"/>
        <g transform="translate(520 570) rotate(-12)">
          <path d="M0 0 L-72 -42 Q-96 -30 -72 -6 Z" fill="#8B6BFF" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
          <path d="M0 0 L72 -42 Q96 -30 72 -6 Z" fill="#8B6BFF" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
          <path d="M0 0 L-42 62 Q-64 68 -52 44 Z" fill="#6B4EFF" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
          <path d="M0 0 L42 62 Q64 68 52 44 Z" fill="#6B4EFF" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
          <circle r="22" fill="#FFC857" stroke="${INK}" stroke-width="9"/>
        </g>
        ${sparkle(210, 250, 24, '#fff', 0.95)}
        ${sparkle(610, 230, 18, '#FFC857', 0.95)}
        ${sparkle(180, 520, 14, '#FF6FA5', 0.8)}
        ${sparkle(640, 330, 13, '#fff', 0.9)}
      `);

    case 'pens':
      return wrap(`
        ${bg('pens', '#EEF2FF', '#DAE3FF', '#fff')}
        ${deco('violet')}
        <ellipse cx="400" cy="672" rx="190" ry="28" fill="#3C3AA0" opacity=".16"/>
        <g stroke="${INK}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">
          ${[
            ['#FF6FA5', -86],
            ['#FFC857', -52],
            ['#35C99B', -18],
            ['#27B8F5', 18],
            ['#6B4EFF', 52],
            ['#FF8A4C', 86],
          ]
            .map(
              ([c, deg], i) => `
            <g transform="rotate(${deg} 400 430)">
              <rect x="382" y="120" width="36" height="300" rx="18" fill="${c}"/>
              <rect x="382" y="120" width="36" height="74" rx="18" fill="#FFFDF8"/>
              <path d="M388 126 V190" stroke="${INK}" stroke-width="7"/>
              <rect x="382" y="252" width="36" height="22" fill="#FFFDF8" stroke-width="7"/>
            </g>`
            )
            .join('')}
          <path d="M294 420 Q294 380 400 380 Q506 380 506 420 L490 636 Q488 664 460 664 L340 664 Q312 664 310 636 Z" fill="#FFFDF8"/>
          <path d="M310 470 H490" stroke="#6B4EFF" stroke-width="12" opacity=".85"/>
        </g>
        <g transform="translate(400 552)">
          <path d="M-40 -28 L0 -52 L40 -28 L0 0 Z" fill="#FFD86B" stroke="${INK}" stroke-width="7" stroke-linejoin="round" transform="scale(.8)"/>
          ${kawaiiEyes(400, 548, 44, 9, 12)}
          ${blush(400, 568, 70, '#FF8FB8', 0.8)}
        </g>
        ${sparkle(170, 300, 20, '#6B4EFF', 0.8)}
        ${sparkle(640, 520, 18, '#FFC857', 0.95)}
      `);

    case 'squishy':
      return wrap(`
        ${bg('squishy', '#E8F7FF', '#D1EEFF', '#fff')}
        ${deco('blue')}
        <ellipse cx="400" cy="660" rx="215" ry="32" fill="#2E86C1" opacity=".16"/>
        <g stroke="${INK}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">
          <path d="M250 540 C190 520 200 420 268 420 C280 330 380 330 400 372 C420 330 520 330 532 420 C600 420 610 520 550 540 C590 610 500 650 450 612 C420 640 380 640 350 612 C300 650 210 610 250 540 Z" fill="url(#cloudG)"/>
        </g>
        <defs>
          <linearGradient id="cloudG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#B9E6FF"/>
          </linearGradient>
        </defs>
        <path d="M292 450 Q310 390 360 382" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity=".95"/>
        ${kawaiiEyes(400, 492, 84, 15, 20)}
        ${blush(400, 532, 150, '#FF8FB8', 0.85)}
        <path d="M382 530 Q400 550 418 530" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
        <path d="M240 512 Q204 500 214 470 M560 512 Q596 500 586 470" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
        <g fill="#FFC857">
          <path d="M400 300 L408 322 L430 330 L408 338 L400 360 L392 338 L370 330 L392 322 Z" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
        </g>
        ${sparkle(180, 300, 20, '#27B8F5', 0.8)}
        ${sparkle(640, 380, 18, '#FFC857', 0.95)}
        ${sparkle(190, 590, 14, '#FF6FA5', 0.8)}
      `);

    case 'headphones':
      return wrap(`
        ${bg('headphones', '#FFF1E6', '#FFDFC7', '#fff')}
        ${deco('orange')}
        <ellipse cx="400" cy="680" rx="200" ry="26" fill="#B85A28" opacity=".16"/>
        <g stroke="${INK}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">
          <path d="M250 420 L220 270 Q216 250 236 258 L326 330 Z" fill="#FF8A4C"/>
          <path d="M550 420 L580 270 Q584 250 564 258 L474 330 Z" fill="#FF8A4C"/>
          <path d="M250 470 C250 230 550 230 550 470" fill="none" stroke-width="48"/>
          <path d="M250 470 C250 230 550 230 550 470" fill="none" stroke="#FFB38A" stroke-width="24"/>
          <rect x="196" y="400" width="118" height="190" rx="54" fill="#FF8A4C"/>
          <rect x="486" y="400" width="118" height="190" rx="54" fill="#FF8A4C"/>
          <rect x="222" y="432" width="66" height="126" rx="33" fill="#FFF3E3"/>
          <rect x="512" y="432" width="66" height="126" rx="33" fill="#FFF3E3"/>
        </g>
        <g transform="translate(548 500) scale(.5)">
          <path d="M0 -44 L12 -14 L44 -12 L18 8 L28 40 L0 22 L-28 40 L-18 8 L-44 -12 L-12 -14 Z" fill="#FFD86B" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
        </g>
        <g fill="none" stroke="#6B4EFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
          <path d="M140 330 L140 400 L176 400"/>
          <ellipse cx="186" cy="400" rx="20" ry="15" fill="#6B4EFF"/>
          <path d="M660 250 L660 320 L624 320"/>
          <ellipse cx="614" cy="320" rx="20" ry="15" fill="#6B4EFF"/>
        </g>
        ${sparkle(160, 540, 18, '#FFC857', 0.95)}
        ${sparkle(660, 590, 20, '#FF6FA5', 0.85)}
      `);

    default:
      return wrap(`${bg('default', '#EEE9FF', '#DCD2FF', '#fff')}${sparkle(400, 400, 160, '#6B4EFF', 0.7)}`);
  }
}

/* ---------------------------- 吉祥物 小星 ---------------------------- */

export function mascotSvg({ size = 220, mood = 'happy' } = {}) {
  const eyes =
    mood === 'wink'
      ? `<ellipse cx="132" cy="166" rx="15" ry="19" fill="${INK}"/><circle cx="137" cy="159" r="5" fill="#fff"/>
         <path d="M196 168 Q212 152 228 168" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>`
      : mood === 'think'
        ? `<ellipse cx="132" cy="160" rx="15" ry="17" fill="${INK}"/><ellipse cx="212" cy="160" rx="15" ry="17" fill="${INK}"/>
           <circle cx="137" cy="154" r="5" fill="#fff"/><circle cx="217" cy="154" r="5" fill="#fff"/>`
        : `<ellipse cx="132" cy="164" rx="15" ry="20" fill="${INK}"/><ellipse cx="212" cy="164" rx="15" ry="20" fill="${INK}"/>
           <circle cx="137" cy="157" r="5.5" fill="#fff"/><circle cx="217" cy="157" r="5.5" fill="#fff"/>
           <circle cx="127" cy="171" r="2.6" fill="#fff" opacity=".85"/><circle cx="207" cy="171" r="2.6" fill="#fff" opacity=".85"/>`;
  const mouth =
    mood === 'think'
      ? `<ellipse cx="172" cy="198" rx="8" ry="10" fill="${INK}"/>`
      : `<path d="M154 190 Q163 202 172 191 Q181 202 190 190" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 340 340">
  <defs>
    <linearGradient id="mbody" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFE88A"/><stop offset=".55" stop-color="#FFC857"/><stop offset="1" stop-color="#FF9E6B"/>
    </linearGradient>
    <linearGradient id="mear" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFD1E8"/><stop offset="1" stop-color="#FF9BC8"/>
    </linearGradient>
    <radialGradient id="mglow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#FFD86B" stop-opacity=".55"/><stop offset="1" stop-color="#FFD86B" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle cx="170" cy="180" r="160" fill="url(#mglow)"/>
  <g stroke="${INK}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">
    <path d="M82 118 L66 38 Q64 22 82 30 L154 86 Z" fill="url(#mbody)"/>
    <path d="M258 118 L274 38 Q276 22 258 30 L186 86 Z" fill="url(#mbody)"/>
    <path d="M98 100 L88 56 L132 88 Z" fill="url(#mear)" stroke-width="0"/>
    <path d="M242 100 L252 56 L208 88 Z" fill="url(#mear)" stroke-width="0"/>
    <path d="M170 72 L276 118 Q308 132 300 176 L282 236 Q268 288 212 304 L170 318 L128 304 Q72 288 58 236 L40 176 Q32 132 64 118 Z" fill="url(#mbody)"/>
    <path d="M92 128 Q170 156 248 128" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="2 14" opacity=".75"/>
    <ellipse cx="72" cy="226" rx="20" ry="28" fill="#FFC857" transform="rotate(22 72 226)"/>
    <ellipse cx="268" cy="226" rx="20" ry="28" fill="#FFC857" transform="rotate(-22 268 226)"/>
    <ellipse cx="128" cy="306" rx="30" ry="18" fill="#FFB84D"/>
    <ellipse cx="212" cy="306" rx="30" ry="18" fill="#FFB84D"/>
  </g>
  ${eyes}
  <ellipse cx="104" cy="192" rx="18" ry="10" fill="#FF7FA8" opacity=".85"/>
  <ellipse cx="240" cy="192" rx="18" ry="10" fill="#FF7FA8" opacity=".85"/>
  ${mouth}
  <path d="M170 210 L178 218 L170 226 L162 218 Z" fill="#FF6FA5" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
  <!-- headset -->
  <path d="M48 178 C44 94 110 58 170 58 C230 58 296 94 292 178" fill="none" stroke="${INK}" stroke-width="20" stroke-linecap="round"/>
  <path d="M48 178 C44 94 110 58 170 58 C230 58 296 94 292 178" fill="none" stroke="#27D3F5" stroke-width="10" stroke-linecap="round"/>
  <rect x="26" y="160" width="38" height="62" rx="18" fill="#27D3F5" stroke="${INK}" stroke-width="9"/>
  <rect x="276" y="160" width="38" height="62" rx="18" fill="#27D3F5" stroke="${INK}" stroke-width="9"/>
  <path d="M298 212 Q302 250 254 256" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
  <circle cx="250" cy="256" r="11" fill="#FF6FA5" stroke="${INK}" stroke-width="7"/>
  ${sparkle(36, 90, 14, '#FF6FA5', 0.9)}
  ${sparkle(306, 100, 11, '#27D3F5', 0.9)}
</svg>`;
}

/* ---------------------------- 活动 Banner ---------------------------- */

export function bannerArt(kind) {
  const W = 1280;
  const H = 720;
  const mascot = mascotSvg({ size: 300 });
  const mascotData = `data:image/svg+xml;base64,${Buffer.from(mascot).toString('base64')}`;
  const base = (id, c1, c2, c3) => `
    <defs>
      <linearGradient id="b${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${c1}"/><stop offset=".55" stop-color="${c2}"/><stop offset="1" stop-color="${c3}"/>
      </linearGradient>
      ${dotPattern('bd' + id, '#fff', 0.18, 26)}
    </defs>
    <rect width="${W}" height="${H}" fill="url(#b${id})"/>
    <circle cx="1080" cy="140" r="300" fill="#fff" opacity=".1"/>
    <circle cx="1080" cy="140" r="300" fill="url(#bd${id})"/>
    <circle cx="150" cy="660" r="260" fill="#fff" opacity=".08"/>
  `;
  const texts = (kicker, title, sub, accent = '#FFE88A') => `
    <g font-family="'Noto Sans SC','Microsoft YaHei',sans-serif">
      <rect x="88" y="86" rx="22" width="${kicker.length * 26 + 56}" height="46" fill="#fff" opacity=".2"/>
      <text x="116" y="118" font-size="25" font-weight="700" fill="#fff" letter-spacing="3">${esc(kicker)}</text>
      <text x="88" y="296" font-size="84" font-weight="900" fill="#fff" letter-spacing="2">${esc(title[0])}</text>
      <text x="88" y="398" font-size="84" font-weight="900" fill="${accent}" letter-spacing="2">${esc(title[1])}</text>
      <text x="92" y="484" font-size="30" font-weight="500" fill="#fff" opacity=".92">${esc(sub)}</text>
      <rect x="92" y="548" rx="30" width="270" height="62" fill="#fff"/>
      <text x="128" y="589" font-size="27" font-weight="800" fill="#3B2A9E">立即进入星次元 →</text>
    </g>`;

  if (kind === 'double') {
    return wrap(
      `${base('double', '#5B3DF5', '#9B5CFF', '#FF6FA5')}
      ${sparkle(760, 110, 26, '#fff', 0.9)}${sparkle(120, 560, 18, '#FFE88A', 0.9)}${sparkle(680, 640, 16, '#fff', 0.7)}
      <g transform="translate(1080 600) scale(0.8)" opacity=".97">
        <rect x="-80" y="-35" width="160" height="150" rx="24" fill="#FF6FA5" stroke="#2B2350" stroke-width="10"/>
        <rect x="-100" y="-85" width="200" height="62" rx="20" fill="#FFC857" stroke="#2B2350" stroke-width="10"/>
        <path d="M0 -85 V115 M-80 -8 H80" stroke="#2B2350" stroke-width="10"/>
        <path d="M0 -85 C-50 -135 -70 -95 -30 -85 Z M0 -85 C50 -135 70 -95 30 -85 Z" fill="#FFE88A" stroke="#2B2350" stroke-width="9" stroke-linejoin="round"/>
      </g>
      <image href="${mascotData}" x="880" y="140" width="360" height="360"/>
      ${texts('STARMOE · 双旦礼遇季', ['双旦奇遇夜', '把星星装进礼物'], '12.20 - 01.03 · 满 199 减 30 · 会员双倍星尘', '#FFE88A')}`,
      W,
      H
    );
  }
  if (kind === 'night') {
    return wrap(
      `${base('night', '#1E1A5E', '#3E32B8', '#6B4EFF')}
      ${sparkle(760, 120, 22, '#FFE88A', 0.95)}${sparkle(640, 600, 16, '#fff', 0.8)}${sparkle(110, 580, 18, '#FFD1E8', 0.8)}
      <circle cx="1000" cy="330" r="190" fill="#FFE88A" opacity=".16"/>
      <circle cx="1000" cy="330" r="130" fill="#FFE88A" opacity=".22"/>
      <image href="${mascotData}" x="850" y="130" width="360" height="360"/>
      <g fill="#FFE88A"><circle cx="760" cy="260" r="7"/><circle cx="1170" cy="170" r="6"/><circle cx="1130" cy="590" r="8"/><circle cx="690" cy="500" r="5"/></g>
      ${texts('STARMOE · 晚安治愈计划', ['把月亮', '搬进你的房间'], '银河小夜灯 · 三档柔光 · 伴你入眠', '#FFE88A')}`,
      W,
      H
    );
  }
  if (kind === 'sakura') {
    return wrap(
      `${base('sakura', '#FF8FB8', '#FFB6D4', '#FFE3EF')}
      ${sparkle(760, 120, 24, '#fff', 0.9)}${sparkle(110, 580, 18, '#FFE88A', 0.9)}
      <g transform="translate(1010 350)">
        ${[0, 72, 144, 216, 288].map((d) => `<ellipse cx="0" cy="-96" rx="58" ry="92" fill="#fff" opacity=".92" transform="rotate(${d})"/>`).join('')}
        <circle r="46" fill="#FFC857" stroke="#2B2350" stroke-width="10"/>
      </g>
      <image href="${mascotData}" x="860" y="130" width="340" height="340"/>
      ${texts('STARMOE · 春日手账节', ['把春天', '写进手账里'], '樱语手账本套装 · 记录每一颗小星星', '#FFE88A')}`,
      W,
      H
    );
  }
  return wrap(
    `${base('mascot', '#6B4EFF', '#9B7BFF', '#27D3F5')}
    ${sparkle(770, 120, 24, '#fff', 0.9)}${sparkle(120, 590, 18, '#FFE88A', 0.9)}
    <image href="${mascotData}" x="860" y="150" width="360" height="360"/>
    ${texts('STARMOE · 星次元杂货铺', ['和一万个', '可爱灵魂做朋友'], 'AI 驱动的一站式内容电商品牌', '#FFE88A')}`,
    W,
    H
  );
}

/* ---------------------------- 音频素材：轻快治愈旋律 ---------------------------- */

export function makeMelodyWav({ tempo = 96, seconds = 22, bright = false } = {}) {
  const sr = 22050;
  const total = Math.floor(sr * seconds);
  const data = new Float32Array(total);
  const beat = 60 / tempo;
  // C 大调五声音阶，治愈感
  const chords = bright
    ? [
        [261.63, 329.63, 392.0, 523.25],
        [293.66, 369.99, 440.0, 587.33],
        [329.63, 415.3, 493.88, 659.25],
        [392.0, 493.88, 587.33, 783.99],
      ]
    : [
        [261.63, 329.63, 392.0, 523.25],
        [220.0, 261.63, 329.63, 440.0],
        [174.61, 220.0, 261.63, 349.23],
        [196.0, 246.94, 293.66, 392.0],
      ];
  const addNote = (freq, start, dur, vol = 0.16, type = 'sine') => {
    const s0 = Math.floor(start * sr);
    const n = Math.floor(dur * sr);
    for (let i = 0; i < n && s0 + i < total; i++) {
      const t = i / sr;
      const env = Math.min(1, t / 0.012) * Math.exp(-t * (type === 'bass' ? 2.2 : 3.0));
      const w = Math.sin(2 * Math.PI * freq * t) + 0.32 * Math.sin(4 * Math.PI * freq * t) + 0.12 * Math.sin(6 * Math.PI * freq * t);
      data[s0 + i] += w * env * vol;
    }
  };
  const pattern = [0, 1, 2, 3, 2, 1, 2, 3];
  const bars = Math.ceil(seconds / (beat * 4));
  for (let b = 0; b < bars; b++) {
    const chord = chords[b % chords.length];
    const barStart = b * beat * 4;
    // 低音与和弦铺底
    addNote(chord[0] / 2, barStart, beat * 3.6, 0.16, 'bass');
    chord.forEach((f, i) => addNote(f, barStart + i * 0.04, beat * 3.8, 0.045));
    // 八分音符琶音
    for (let s = 0; s < 8; s++) {
      const idx = pattern[(s + b) % pattern.length];
      addNote(chord[idx] * 2, barStart + s * beat * 0.5, beat * 0.85, s % 2 === 0 ? 0.13 : 0.09);
      if (bright && s % 2 === 0) addNote(chord[(idx + 1) % 4] * 4, barStart + s * beat * 0.5 + 0.02, 0.18, 0.035);
    }
  }
  // 柔和淡入淡出 + 归一化
  const fade = Math.floor(sr * 0.6);
  const buf = Buffer.alloc(44 + total * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + total * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(total * 2, 40);
  for (let i = 0; i < total; i++) {
    let v = data[i];
    if (i < fade) v *= i / fade;
    if (i > total - fade) v *= (total - i) / fade;
    v = Math.max(-1, Math.min(1, v * 1.1));
    buf.writeInt16LE(Math.round(v * 30000), 44 + i * 2);
  }
  return buf;
}

export const PRODUCT_KINDS = ['plush', 'mug', 'notebook', 'lamp', 'snack', 'tote', 'mirror', 'pens', 'squishy', 'headphones'];
