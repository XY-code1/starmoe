// 生成带自定义图标的 Windows 启动快捷方式。
// 关键点：复用一个系统认可的、指向 cmd.exe 的 .lnk 的 ShellLinkHeader + IDList + LinkInfo，
// 只重写 StringData（工作目录 / 参数 / 图标），确保 Windows Shell 能正确解析并“双击即启动”。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ico = path.join(root, 'starmoe-icon.ico');
const desktop = path.join(os.homedir(), 'Desktop');
const TEMPLATE = 'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Node.js\\Node.js command prompt.lnk';

// 直接运行 start.bat（工作目录由快捷方式的 WorkingDirectory 指定），
// 避免 cmd /c start 二次嵌套导致 node 进程在不交互会话下被回收。
const args = `/c "start.bat"`;

const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const strU = (s) => Buffer.concat([u16(Buffer.from(s, 'utf16le').length / 2), Buffer.from(s, 'utf16le')]);

const tpl = fs.readFileSync(TEMPLATE);
const tFlags = tpl.readUInt32LE(20);

// 1) 复用 header（0..76），改写 LinkFlags：保留 IDList|LinkInfo|IsUnicode，
//    开启 WorkDir|Args|IconLocation，关闭 RelativePath（避免相对路径干扰）。
const header = Buffer.from(tpl.subarray(0, 76));
const newFlags = 0x1 | 0x2 | 0x10 | 0x20 | 0x40 | 0x80;
header.writeUInt32LE(newFlags, 20);
header.writeUInt32LE(0, 56); // IconIndex = 0
header.writeUInt32LE(7, 60); // ShowCommand = 7，最小化黑窗，突出浏览器

let pos = 76;
// 2) 复用 IDList（含 2 字节长度前缀），目标 cmd.exe
let idList = Buffer.alloc(0);
if (tFlags & 0x1) {
  const idLen = tpl.readUInt16LE(pos);
  idList = Buffer.from(tpl.subarray(pos, pos + 2 + idLen));
  pos += 2 + idLen;
}
// 3) 复用 LinkInfo
let linkInfo = Buffer.alloc(0);
if (tFlags & 0x2) {
  const liSize = tpl.readUInt32LE(pos);
  linkInfo = Buffer.from(tpl.subarray(pos, pos + liSize));
  pos += liSize;
}
// 4) 重写 StringData（顺序：WorkDir -> Args -> IconLocation）
const stringData = Buffer.concat([
  strU(root), // WORKING_DIR
  strU(args), // COMMAND_LINE_ARGUMENTS
  strU(ico),  // ICON_LOCATION
]);
const terminal = Buffer.alloc(4); // ExtraData 结束块

const out = Buffer.concat([header, idList, linkInfo, stringData, terminal]);
for (const dir of [root, desktop]) {
  const lnk = path.join(dir, '启动星次元驾驶舱.lnk');
  fs.writeFileSync(lnk, out);
  console.log('已创建:', lnk, `(${out.length} bytes)`);
}
