// 星次元 · 视频渲染引擎（本地 FFmpeg 合成 + 即梦 / Vidu 云端适配器）
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import sharp from 'sharp';
import {
  get, all, run, getDataDir, getVideoConfig, localNow, parseJson, audit, notify,
} from './db.mjs';
import { buildLocalStoryboard } from './ai.mjs';

const r2 = (n) => Math.round(n * 100) / 100;

const RATIOS = {
  '9:16': { w: 1080, h: 1920, label: '竖屏 9:16' },
  '16:9': { w: 1280, h: 720, label: '横屏 16:9' },
  '1:1': { w: 1080, h: 1080, label: '方形 1:1' },
  '4:3': { w: 1080, h: 810, label: '横屏 4:3' },
};
export function ratioDims(ratio) {
  return RATIOS[ratio] || RATIOS['9:16'];
}

const THEMES = {
  sakura: { c1: '#FF6FA5', c2: '#FF9BC8', c3: '#FFE3EF', accent: '#FFE88A', ink: '#3D1740' },
  galaxy: { c1: '#22175F', c2: '#5B3DF5', c3: '#8B6BFF', accent: '#FFE88A', ink: '#FFFFFF' },
  mint: { c1: '#16A085', c2: '#3FD6B0', c3: '#C8F7E8', accent: '#FFE88A', ink: '#0D3B33' },
  sunset: { c1: '#FF7A45', c2: '#FF9F6B', c3: '#FFD36B', accent: '#6B4EFF', ink: '#4A1D08' },
  lemon: { c1: '#FFC23C', c2: '#FFD86B', c3: '#FFF2B8', accent: '#FF6FA5', ink: '#4A3208' },
  violet: { c1: '#5B3DF5', c2: '#8B6BFF', c3: '#FF6FA5', accent: '#FFE88A', ink: '#FFFFFF' },
};

function esc(s = '') {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function wrapLines(text, maxChars, maxLines = 2) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return [''];
  const lines = [];
  let cur = '';
  for (const ch of t) {
    cur += ch;
    if (cur.length >= maxChars) {
      lines.push(cur);
      cur = '';
    }
  }
  if (cur) lines.push(cur);
  // 避免第二行以标点开头（孤立的问号、句号等）
  for (let i = 1; i < lines.length; i++) {
    while (lines[i] && /^[，。！？、；：…～）】》”’]/.test(lines[i]) && lines[i - 1].length > 1) {
      lines[i] = lines[i - 1].slice(-1) + lines[i];
      lines[i - 1] = lines[i - 1].slice(0, -1);
    }
  }
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].slice(0, Math.max(1, maxChars - 1)) + '…';
    return kept;
  }
  return lines;
}
const star = (x, y, s, fill, opacity = 1) =>
  `<path d="M ${x} ${y - s} Q ${x} ${y} ${x + s} ${y} Q ${x} ${y} ${x} ${y + s} Q ${x} ${y} ${x - s} ${y} Q ${x} ${y} ${x} ${y - s} Z" fill="${fill}" opacity="${opacity}"/>`;

function resolveAssetFile(url) {
  if (!url) return null;
  const clean = String(url).split('?')[0];
  if (clean.startsWith('/uploads/')) return path.join(getDataDir(), 'uploads', clean.slice('/uploads/'.length));
  if (clean.startsWith('/renders/')) return path.join(getDataDir(), 'renders', clean.slice('/renders/'.length));
  return null;
}

async function frameSvg({ scene, index, total, dims, styleKey, projectTitle }) {
  const { w: W, h: H } = dims;
  const t = THEMES[scene.theme] || THEMES[styleKey] || THEMES.sakura;
  const portrait = H > W * 1.2;
  const landscape = W > H * 1.2;
  const square = !portrait && !landscape;
  const titleSize = portrait ? 90 : landscape ? 66 : 64;
  const subSize = portrait ? 40 : landscape ? 30 : 30;
  const titleLines = wrapLines(scene.title || projectTitle || '星次元好物', portrait ? 8 : landscape ? 8 : 9, 2);
  const subLines = wrapLines(scene.subtitle || '', portrait ? 13 : landscape ? 14 : 15, 2);

  // 图片区域与文字布局
  let imgBox, textX, titleY, subY, chipY, brandY, sceneY, mascotBox = null;
  if (portrait) {
    imgBox = { x: 70, y: 240, w: W - 140, h: 980, rx: 52 };
    textX = 86; titleY = 1372; subY = 1372 + titleLines.length * (titleSize + 10) + 36; chipY = H - 226; brandY = 122; sceneY = 122;
    mascotBox = { x: W - 236, y: H - 306, size: 220 };
  } else if (landscape) {
    imgBox = { x: Math.round(W * 0.5), y: 100, w: Math.round(W * 0.445), h: H - 200, rx: 44 };
    textX = 76; titleY = 292; subY = 292 + titleLines.length * (titleSize + 8) + 36; chipY = H - 150; brandY = 72; sceneY = 72;
  } else {
    imgBox = { x: 220, y: 146, w: W - 440, h: 520, rx: 44 };
    textX = 84; titleY = 760; subY = 760 + titleLines.length * (titleSize + 6) + 18; chipY = H - 104; brandY = 70; sceneY = 70;
  }

  // 主图（转 PNG 并 base64 嵌入）
  let imageEl = '';
  const file = resolveAssetFile(scene.materialUrl);
  if (file && fs.existsSync(file) && /\.(png|jpe?g|webp|svg|gif|bmp)$/i.test(file)) {
    try {
      const buf = await sharp(file).resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
      imageEl = `<image href="data:image/png;base64,${buf.toString('base64')}" x="${imgBox.x}" y="${imgBox.y}" width="${imgBox.w}" height="${imgBox.h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#imgClip)"/>`;
    } catch {
      imageEl = '';
    }
  }
  const mascotFile = path.join(getDataDir(), 'uploads', 'seed', 'mascot.png');
  let mascotEl = '';
  if (mascotBox && fs.existsSync(mascotFile)) {
    try {
      const mb = await sharp(mascotFile).resize({ width: 420 }).png().toBuffer();
      mascotEl = `<circle cx="${mascotBox.x + mascotBox.size / 2}" cy="${mascotBox.y + mascotBox.size / 2}" r="${mascotBox.size / 2 + 10}" fill="#fff" opacity=".95"/><image href="data:image/png;base64,${mb.toString('base64')}" x="${mascotBox.x}" y="${mascotBox.y}" width="${mascotBox.size}" height="${mascotBox.size}"/>`;
    } catch { /* ignore */ }
  }

  // 背景与装饰
  const dots = `<pattern id="dots" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="5" fill="#fff" opacity=".5"/></pattern>`;
  const decor = `
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${t.c1}"/><stop offset=".55" stop-color="${t.c2}"/><stop offset="1" stop-color="${t.c3}"/>
      </linearGradient>
      <clipPath id="imgClip"><rect x="${imgBox.x}" y="${imgBox.y}" width="${imgBox.w}" height="${imgBox.h}" rx="${imgBox.rx}"/></clipPath>
      ${dots}
    </defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <circle cx="${W * 0.86}" cy="${H * 0.12}" r="${W * 0.34}" fill="#fff" opacity=".12"/>
    <circle cx="${W * 0.86}" cy="${H * 0.12}" r="${W * 0.34}" fill="url(#dots)"/>
    <circle cx="${W * 0.08}" cy="${H * 0.93}" r="${W * 0.36}" fill="#fff" opacity=".08"/>
    <path d="M ${-W * 0.1} ${H * 0.72} L ${W * 0.55} ${-H * 0.05} L ${W * 0.66} ${-H * 0.05} L ${-W * 0.02} ${H * 0.8} Z" fill="#fff" opacity=".06"/>
    ${star(W * 0.9, H * 0.09, 28, t.accent, 0.95)}
    ${star(W * 0.07, H * 0.2, 18, '#fff', 0.8)}
    ${star(W * 0.93, H * 0.9, 22, '#fff', 0.75)}
    ${star(W * 0.13, H * 0.84, 14, t.accent, 0.85)}
    <circle cx="${W * 0.82}" cy="${H * 0.24}" r="9" fill="${t.accent}" opacity=".9"/>
    <circle cx="${W * 0.05}" cy="${H * 0.6}" r="8" fill="#fff" opacity=".7"/>
  `;

  // 图片卡片（白边 + 阴影）
  const card = `
    <rect x="${imgBox.x + 10}" y="${imgBox.y + 16}" width="${imgBox.w}" height="${imgBox.h}" rx="${imgBox.rx}" fill="#1B1145" opacity=".22"/>
    <rect x="${imgBox.x}" y="${imgBox.y}" width="${imgBox.w}" height="${imgBox.h}" rx="${imgBox.rx}" fill="#fff" opacity=".92"/>
    ${imageEl}
    <rect x="${imgBox.x}" y="${imgBox.y}" width="${imgBox.w}" height="${imgBox.h}" rx="${imgBox.rx}" fill="none" stroke="#fff" stroke-width="12"/>
  `;

  // 顶部品牌条
  const brand = `
    <g font-family="'Noto Sans SC','Microsoft YaHei',sans-serif">
      <rect x="${textX}" y="${brandY - 38}" rx="26" width="${landscape ? 270 : 300}" height="54" fill="#fff" opacity=".22"/>
      <text x="${textX + 26}" y="${brandY}" font-size="${landscape ? 24 : 27}" font-weight="800" fill="#fff" letter-spacing="1">★ 星次元 · 小星种草</text>
      <text x="${W - 70}" y="${sceneY}" text-anchor="end" font-size="${landscape ? 26 : 30}" font-weight="800" fill="#fff" opacity=".92">0${index + 1} / 0${total}</text>
    </g>
  `;

  // 标题与副标题
  let titleSvg = '';
  titleLines.forEach((line, i) => {
    const y = titleY + i * (titleSize + 10);
    titleSvg += `<text x="${textX + 5}" y="${y + 6}" font-size="${titleSize}" font-weight="900" fill="#1B1145" opacity=".28">${esc(line)}</text>`;
    titleSvg += `<text x="${textX}" y="${y}" font-size="${titleSize}" font-weight="900" fill="#FFFFFF" letter-spacing="1">${esc(line)}</text>`;
  });
  const subW = landscape ? 500 : square ? 600 : 620;
  const pillH = subLines.length * (subSize + 12) + 34;
  const subSvg = `
    <rect x="${textX}" y="${subY - subSize - 8}" rx="${Math.min(30, pillH / 2)}" width="${subW}" height="${pillH}" fill="#FFFFFF" opacity=".94"/>
    ${subLines
      .map((line, i) => `<text x="${textX + 26}" y="${subY + i * (subSize + 12)}" font-size="${subSize}" font-weight="700" fill="${t.ink === '#FFFFFF' ? '#2B2350' : t.ink}">${esc(line)}</text>`)
      .join('')}
  `;
  // 行动号召胶囊：紧贴副标题下方，绝不与副标题重叠
  chipY = Math.max(chipY, subY - subSize - 8 + pillH + (portrait ? 16 : 14));
  const chipW = portrait ? 450 : landscape ? 370 : 400;
  const chipH = portrait ? 72 : landscape ? 56 : 48;
  const chipFont = portrait ? 28 : landscape ? 24 : 24;
  const chip = `
    <rect x="${textX}" y="${chipY}" rx="${chipH / 2}" width="${chipW}" height="${chipH}" fill="${t.accent}"/>
    <text x="${textX + 28}" y="${chipY + chipH * 0.68}" font-family="'Noto Sans SC','Microsoft YaHei',sans-serif" font-size="${chipFont}" font-weight="900" fill="#2B2350">星次元杂货铺 · 立即种草 →</text>
  `;

  // 底部进度条
  const barY = H - (portrait ? 54 : 16);
  const barX = portrait ? 86 : landscape ? 76 : 84;
  const barW = portrait ? W - 172 : landscape ? 420 : 500;
  const progress = `<rect x="${barX}" y="${barY}" width="${barW}" height="8" rx="4" fill="#fff" opacity=".28"/><rect x="${barX}" y="${barY}" width="${Math.round((barW * (index + 1)) / total)}" height="8" rx="4" fill="#fff" opacity=".95"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${decor}
    ${card}
    ${brand}
    <g font-family="'Noto Sans SC','Microsoft YaHei',sans-serif">${titleSvg}${subSvg}${chip}</g>
    ${mascotEl}
    ${progress}
  </svg>`;
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d.toString(); if (err.length > 8000) err = err.slice(-4000); });
    p.on('error', (e) => reject(new Error(`无法启动 ffmpeg：${e.message}`)));
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg 渲染失败（退出码 ${code}）：${err.slice(-500)}`))));
  });
}

async function renderLocal(project, renderId) {
  const dims = ratioDims(project.ratio);
  const scenes = Array.isArray(project.storyboard) ? project.storyboard : [];
  if (!scenes.length) throw new Error('分镜为空，请先添加至少一个场景。');
  const tmp = path.join(getDataDir(), 'renders', `tmp-${renderId}`);
  fs.mkdirSync(tmp, { recursive: true });
  const total = scenes.reduce((s, sc) => s + Math.max(1.5, Math.min(8, Number(sc.duration) || 3)), 0);
  let list = '';
  for (let i = 0; i < scenes.length; i++) {
    const svg = await frameSvg({ scene: scenes[i], index: i, total: scenes.length, dims, styleKey: project.style, projectTitle: project.title });
    const frameFile = path.join(tmp, `frame-${String(i).padStart(2, '0')}.png`);
    await sharp(Buffer.from(svg)).png().toFile(frameFile);
    const dur = Math.max(1.5, Math.min(8, Number(scenes[i].duration) || 3));
    list += `file '${frameFile.replace(/\\/g, '/')}'\nduration ${dur}\n`;
    run('UPDATE renders SET progress = ? WHERE id = ?', [10 + Math.round(((i + 1) / scenes.length) * 55), renderId]);
  }
  const listFile = path.join(tmp, 'list.txt');
  fs.writeFileSync(listFile, list);
  const outFile = path.join(getDataDir(), 'renders', `render-${renderId}.mp4`);
  let bgmFile = null;
  if (project.bgm_asset_id) {
    const a = get('SELECT * FROM assets WHERE id = ?', [project.bgm_asset_id]);
    if (a) {
      const f = resolveAssetFile(a.url);
      if (f && fs.existsSync(f)) bgmFile = f;
    }
  }
  const args = ['-y', '-f', 'concat', '-safe', '0', '-i', listFile];
  if (bgmFile) args.push('-stream_loop', '-1', '-i', bgmFile);
  if (bgmFile) {
    args.push('-filter_complex', '[0:v]fps=30,format=yuv420p[v];[1:a]volume=0.32[a]', '-map', '[v]', '-map', '[a]', '-c:a', 'aac', '-b:a', '128k', '-shortest');
  } else {
    args.push('-vf', 'fps=30,format=yuv420p', '-an');
  }
  args.push('-t', String(r2(total)), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outFile);
  run('UPDATE renders SET progress = 70 WHERE id = ?', [renderId]);
  await runFfmpeg(args);
  if (!fs.existsSync(outFile) || fs.statSync(outFile).size < 1000) throw new Error('渲染输出文件为空。');
  run('UPDATE renders SET progress = 96 WHERE id = ?', [renderId]);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  return { outputUrl: `/renders/render-${renderId}.mp4`, duration: r2(total) };
}

/* ============================ 云端视频模型适配器 ============================ */

export function getVideoProviders() {
  const cfg = getVideoConfig();
  return [
    { id: 'local', name: '星次元本地引擎', badge: '开箱即用', ready: true, desc: 'FFmpeg + 智能分镜合成，支持商品图、Banner、BGM 与字幕动效，约 10-20 秒出片。', models: ['starmoe-motion-v1'], note: '离线可用，不消耗云端额度' },
    { id: 'jimeng', name: '即梦 AI', badge: '火山方舟', ready: !!cfg.jimeng.apiKey, desc: '接入火山方舟 Seedance 视频生成模型，根据分镜文案生成 5 秒云端成片。', models: [cfg.jimeng.model], note: cfg.jimeng.apiKey ? `已配置 · ${cfg.jimeng.model}` : '需在系统设置中配置方舟 API Key' },
    { id: 'vidu', name: 'Vidu', badge: '生数科技', ready: !!cfg.vidu.apiKey, desc: '接入 Vidu 文生视频 API，适合快速生成氛围感商品短片。', models: [cfg.vidu.model], note: cfg.vidu.apiKey ? `已配置 · ${cfg.vidu.model}` : '需在系统设置中配置 Vidu API Key' },
  ];
}

function buildCloudPrompt(project) {
  const scenes = project.storyboard || [];
  const lines = scenes.map((s, i) => `镜头${i + 1}：${s.title}，${s.subtitle || ''}`).join('；');
  const styleMap = { sakura: '粉樱治愈', galaxy: '星河梦幻', mint: '清新薄荷', sunset: '暖阳橘粉', lemon: '明亮柠檬黄', violet: '星紫霓虹' };
  return `电商种草短视频，${styleMap[project.style] || '粉樱治愈'}二次元轻科幻风格，可爱星星猫IP元素，画面干净明亮，商品特写清晰，运镜流畅。主题：${project.title}。分镜：${lines}。竖屏构图，高饱和柔光，适合年轻消费者。`;
}

async function downloadTo(url, dest, headers = {}) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`下载成片失败（${res.status}）`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
}

async function processCloud(project, renderId, provider) {
  const cfg = getVideoConfig();
  const prompt = buildCloudPrompt(project);
  run('UPDATE renders SET prompt = ?, progress = 12 WHERE id = ?', [prompt, renderId]);
  const outFile = path.join(getDataDir(), 'renders', `render-${renderId}.mp4`);
  if (provider === 'jimeng') {
    const c = cfg.jimeng;
    if (!c.apiKey) throw new Error('即梦 AI 尚未配置 API Key，请前往「系统设置 → 视频渲染」完成配置。');
    const base = c.baseUrl.replace(/\/+$/, '');
    const ratio = project.ratio === '9:16' ? '9:16' : project.ratio === '16:9' ? '16:9' : '1:1';
    const res = await fetch(`${base}/contents/generations/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.apiKey}` },
      body: JSON.stringify({ model: c.model, content: [{ type: 'text', text: prompt }], ratio, duration: 5, watermark: false }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`即梦任务提交失败（${res.status}）：${text.slice(0, 200)}`);
    const data = JSON.parse(text);
    const taskId = data.id || data.task_id;
    if (!taskId) throw new Error('即梦未返回任务 ID。');
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 6000));
      const pr = await fetch(`${base}/contents/generations/tasks/${taskId}`, { headers: { Authorization: `Bearer ${c.apiKey}` } });
      const pd = await pr.json();
      const st = pd.status;
      if (st === 'succeeded') {
        const url = pd.content?.video_url;
        if (!url) throw new Error('即梦任务成功但未返回视频地址。');
        await downloadTo(url, outFile);
        return { outputUrl: `/renders/render-${renderId}.mp4`, duration: 5, prompt };
      }
      if (st === 'failed' || st === 'cancelled') throw new Error(`即梦任务失败：${pd.error?.message || st}`);
      run('UPDATE renders SET progress = ? WHERE id = ?', [Math.min(90, 18 + i * 2), renderId]);
    }
    throw new Error('即梦任务等待超时，请稍后重试。');
  }
  if (provider === 'vidu') {
    const c = cfg.vidu;
    if (!c.apiKey) throw new Error('Vidu 尚未配置 API Key，请前往「系统设置 → 视频渲染」完成配置。');
    const base = c.baseUrl.replace(/\/+$/, '');
    const res = await fetch(`${base}/text2video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Token ${c.apiKey}` },
      body: JSON.stringify({ model: c.model, prompt, duration: 5, aspect_ratio: project.ratio === '9:16' ? '9:16' : '16:9', resolution: '720p' }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Vidu 任务提交失败（${res.status}）：${text.slice(0, 200)}`);
    const data = JSON.parse(text);
    const taskId = data.task_id || data.id;
    if (!taskId) throw new Error('Vidu 未返回任务 ID。');
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 6000));
      const pr = await fetch(`${base}/tasks/${taskId}/creations`, { headers: { Authorization: `Token ${c.apiKey}` } });
      const pd = await pr.json();
      const st = pd.state || pd.status;
      if (st === 'success' || st === 'succeeded') {
        const url = pd.creations?.[0]?.url;
        if (!url) throw new Error('Vidu 任务成功但未返回视频地址。');
        await downloadTo(url, outFile);
        return { outputUrl: `/renders/render-${renderId}.mp4`, duration: 5, prompt };
      }
      if (st === 'failed' || st === 'error') throw new Error(`Vidu 任务失败：${pd.err_code || st}`);
      run('UPDATE renders SET progress = ? WHERE id = ?', [Math.min(90, 18 + i * 2), renderId]);
    }
    throw new Error('Vidu 任务等待超时，请稍后重试。');
  }
  throw new Error(`不支持的渲染服务：${provider}`);
}

export function rowToRender(r) {
  return r || null;
}

export function startRender(projectId, providerOverride) {
  const project = get('SELECT * FROM video_projects WHERE id = ?', [projectId]);
  if (!project) throw Object.assign(new Error('视频项目不存在'), { status: 404 });
  const parsed = { ...project, storyboard: parseJson(project.storyboard, []) };
  const cfg = getVideoConfig();
  let provider = providerOverride || project.provider || 'local';
  if (provider === 'auto') provider = cfg.jimeng?.apiKey ? 'jimeng' : cfg.vidu?.apiKey ? 'vidu' : 'local';
  if (!['local', 'jimeng', 'vidu'].includes(provider)) throw Object.assign(new Error('不支持的渲染服务'), { status: 400 });
  if (provider === 'jimeng' && !cfg.jimeng.apiKey) throw Object.assign(new Error('即梦 AI 尚未配置 API Key，请先到「系统设置 → 视频渲染」配置，或切换为本地引擎。'), { status: 400 });
  if (provider === 'vidu' && !cfg.vidu.apiKey) throw Object.assign(new Error('Vidu 尚未配置 API Key，请先到「系统设置 → 视频渲染」配置，或切换为本地引擎。'), { status: 400 });
  if (!parsed.storyboard?.length) throw Object.assign(new Error('分镜为空，请先添加场景或使用 AI 智能分镜。'), { status: 400 });
  const r = run('INSERT INTO renders (project_id, provider, status, progress, prompt, created_at) VALUES (?,?,?,?,?,?)', [project.id, provider, 'queued', 2, '', localNow()]);
  const renderId = r.lastId;
  run("UPDATE video_projects SET provider = ?, status = 'rendering', updated_at = ? WHERE id = ?", [provider, localNow(), project.id]);
  setImmediate(async () => {
    try {
      run("UPDATE renders SET status = 'rendering', progress = 6 WHERE id = ?", [renderId]);
      const out = provider === 'local' ? await renderLocal(parsed, renderId) : await processCloud(parsed, renderId, provider);
      run("UPDATE renders SET status = 'completed', progress = 100, output_url = ?, duration = ?, error = NULL, completed_at = ? WHERE id = ?", [out.outputUrl, out.duration, localNow(), renderId]);
      run("UPDATE video_projects SET status = 'ready', updated_at = ? WHERE id = ?", [localNow(), project.id]);
      const existing = get("SELECT id FROM assets WHERE url = ?", [out.outputUrl]);
      if (!existing) {
        const f = path.join(getDataDir(), 'renders', `render-${renderId}.mp4`);
        run('INSERT INTO assets (name, type, mime, size, url, thumb_url, tags, source, created_at) VALUES (?,?,?,?,?,?,?,?,?)', [`${project.title} · 成片 #${renderId}`, 'video', 'video/mp4', fs.existsSync(f) ? fs.statSync(f).size : 0, out.outputUrl, null, JSON.stringify(['成片', '视频工坊']), 'render', localNow()]);
      }
      notify('视频成片已生成', `《${project.title}》已由${provider === 'local' ? '本地引擎' : provider === 'jimeng' ? '即梦 AI' : 'Vidu'}渲染完成，快去预览吧！`, 'video');
      audit('小星', '渲染视频成片', project.title, `渲染 #${renderId} 完成，时长 ${out.duration}s`);
    } catch (e) {
      run("UPDATE renders SET status = 'failed', error = ?, completed_at = ? WHERE id = ?", [String(e.message || e).slice(0, 500), localNow(), renderId]);
      run("UPDATE video_projects SET status = 'draft', updated_at = ? WHERE id = ?", [localNow(), project.id]);
      notify('视频渲染失败', `《${project.title}》渲染失败：${String(e.message || e).slice(0, 120)}`, 'warning');
    }
  });
  return get('SELECT * FROM renders WHERE id = ?', [renderId]);
}

export async function ensureSampleRender() {
  const existing = get('SELECT * FROM video_projects LIMIT 1');
  if (existing) return;
  const product = get("SELECT * FROM products WHERE image LIKE '%lamp.png' LIMIT 1");
  const assets = all('SELECT * FROM assets');
  const sb = buildLocalStoryboard({ topic: '银河小夜灯 · 晚安种草原生', product, style: 'sakura', assets });
  const bgm = get("SELECT id FROM assets WHERE name LIKE '%星夜轻音乐%' LIMIT 1");
  const r = run(
    'INSERT INTO video_projects (title, ratio, provider, style, bgm_asset_id, storyboard, cover, topic, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    ['银河小夜灯 · 晚安种草原生', '9:16', 'local', 'sakura', bgm?.id || null, JSON.stringify(sb), sb[0].materialUrl, '银河小夜灯 · 晚安种草原生', 'draft', localNow(), localNow()]
  );
  const render = startRender(r.lastId, 'local');
  // 等待本地渲染完成（最多 45 秒），让首次打开就能看到示例成片
  for (let i = 0; i < 90; i++) {
    await new Promise((res) => setTimeout(res, 500));
    const cur = get('SELECT status FROM renders WHERE id = ?', [render.id]);
    if (cur?.status === 'completed' || cur?.status === 'failed') break;
  }
}
