// 生成「星次元 · AI 电商智能体驾驶舱」专属二次元图标（多尺寸 ICO + 预览 PNG）
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#14171E"/>
      <stop offset="0.52" stop-color="#3A2A0C"/>
      <stop offset="1" stop-color="#C98A12"/>
    </linearGradient>
    <linearGradient id="star" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFF3D6"/>
      <stop offset="1" stop-color="#FFC24A"/>
    </linearGradient>
    <linearGradient id="band" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#1B1D22"/>
      <stop offset="1" stop-color="#22B8CF"/>
    </linearGradient>
    <filter id="shadow" x="-40%" y="-40%" width="180%" height="180%">
      <feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#0C0E12" flood-opacity="0.45"/>
    </filter>
  </defs>
  <rect x="8" y="8" width="240" height="240" rx="56" fill="url(#bg)"/>
  <g fill="#FFFFFF" opacity="0.85">
    <path d="M36 66 l4 11 11 4 -11 4 -4 11 -4-11 -11-4 11-4z"/>
    <path d="M214 70 l3 9 9 3 -9 3 -3 9 -3-9 -9-3 9-3z"/>
    <path d="M204 188 l3 8 8 3 -8 3 -3 8 -3-8 -8-3 8-3z"/>
    <circle cx="46" cy="188" r="4"/>
    <circle cx="196" cy="46" r="3"/>
  </g>
  <path d="M76 84 L96 46 L120 80 Z" fill="#E8A05C" stroke="#FFFFFF" stroke-width="5" stroke-linejoin="round"/>
  <path d="M180 84 L160 46 L136 80 Z" fill="#E8A05C" stroke="#FFFFFF" stroke-width="5" stroke-linejoin="round"/>
  <path d="M87 76 L98 58 L109 76 Z" fill="#F6DDC4"/>
  <path d="M169 76 L158 58 L147 76 Z" fill="#F6DDC4"/>
  <path d="M128 52 L152 100 L204 108 L166 146 L175 198 L128 172 L81 198 L90 146 L52 108 L104 100 Z"
        fill="url(#star)" stroke="#FFFFFF" stroke-width="6" stroke-linejoin="round" filter="url(#shadow)"/>
  <path d="M76 122 A52 52 0 0 1 180 122" fill="none" stroke="#1B1D22" stroke-width="16" stroke-linecap="round"/>
  <path d="M76 122 A52 52 0 0 1 180 122" fill="none" stroke="url(#band)" stroke-width="8" stroke-linecap="round"/>
  <rect x="60" y="110" width="30" height="48" rx="15" fill="#1B1D22" stroke="#FFFFFF" stroke-width="4"/>
  <rect x="166" y="110" width="30" height="48" rx="15" fill="#1B1D22" stroke="#FFFFFF" stroke-width="4"/>
  <circle cx="75" cy="134" r="7" fill="#7DD3FC"/>
  <circle cx="181" cy="134" r="7" fill="#7DD3FC"/>
  <ellipse cx="106" cy="130" rx="11" ry="14" fill="#0C0E12"/>
  <ellipse cx="150" cy="130" rx="11" ry="14" fill="#0C0E12"/>
  <circle cx="110" cy="125" r="4" fill="#FFFFFF"/>
  <circle cx="154" cy="125" r="4" fill="#FFFFFF"/>
  <ellipse cx="91" cy="147" rx="7" ry="4" fill="#D98466" opacity="0.85"/>
  <ellipse cx="165" cy="147" rx="7" ry="4" fill="#D98466" opacity="0.85"/>
  <path d="M116 150 Q128 162 140 150" fill="none" stroke="#6E4A0C" stroke-width="5" stroke-linecap="round"/>
  <circle cx="128" cy="106" r="5" fill="#FFFFFF" opacity="0.9"/>
</svg>`;

const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = [];
for (const size of sizes) {
  pngs.push({ size, buffer: await sharp(Buffer.from(svg)).resize(size, size).png().toBuffer() });
}

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
const dir = Buffer.alloc(16 * sizes.length);
let offset = 6 + 16 * sizes.length;
sizes.forEach((size, i) => {
  const o = i * 16;
  dir[o] = size === 256 ? 0 : size;
  dir[o + 1] = size === 256 ? 0 : size;
  dir[o + 4] = 1;
  dir[o + 6] = 32;
  dir.writeUInt32LE(pngs[i].buffer.length, o + 8);
  dir.writeUInt32LE(offset, o + 12);
  offset += pngs[i].buffer.length;
});
const icoPath = path.join(root, 'starmoe-icon.ico');
fs.writeFileSync(icoPath, Buffer.concat([header, dir, ...pngs.map((p) => p.buffer)]));
await sharp(Buffer.from(svg)).resize(512, 512).png().toFile(path.join(root, 'starmoe-icon-preview.png'));
console.log('图标已生成:', icoPath);
