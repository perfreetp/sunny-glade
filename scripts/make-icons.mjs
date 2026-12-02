/**
 * 零依赖生成 PWA 图标（PNG）：手绘样方框 + 网格 + 琥珀色角标 + 幼苗。
 * 输出 public/icons/icon-192.png、icon-512.png、icon-maskable-512.png。
 * 运行：npm run icons
 */
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(OUT, { recursive: true });

/* ---------- CRC32 / PNG 编码 ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- 光栅绘制（主画布 1024，再盒式缩小） ---------- */
function makeCanvas(S) {
  return { S, buf: new Uint8Array(S * S * 4) };
}
function blendPx(cv, x, y, r, g, b, a) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= cv.S || y >= cv.S) return;
  const i = (y * cv.S + x) * 4;
  const aa = Math.max(0, Math.min(1, a));
  const ia = 1 - aa;
  cv.buf[i] = Math.round(r * aa + cv.buf[i] * ia);
  cv.buf[i + 1] = Math.round(g * aa + cv.buf[i + 1] * ia);
  cv.buf[i + 2] = Math.round(b * aa + cv.buf[i + 2] * ia);
  cv.buf[i + 3] = 255;
}
function fillRect(cv, x0, y0, w, h, [r, g, b], a = 1) {
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(cv.S, y0 + h); y++)
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(cv.S, x0 + w); x++)
      blendPx(cv, x, y, r, g, b, a);
}
function fillCircle(cv, cx, cy, rad, color, a = 1) {
  for (let y = Math.floor(cy - rad); y <= cy + rad; y++)
    for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= rad) blendPx(cv, x, y, ...color, a * Math.min(1, rad - d + 0.5));
    }
}
function fillEllipse(cv, cx, cy, rx, ry, ang, color, a = 1) {
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const R = Math.ceil(Math.max(rx, ry));
  for (let y = Math.floor(cy - R); y <= cy + R; y++)
    for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      const v = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
      if (v <= 1) blendPx(cv, x, y, ...color, a);
    }
}
function thickLine(cv, x0, y0, x1, y1, w, color, a = 1) {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(1, w * 0.35));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fillCircle(cv, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w / 2, color, a);
  }
}

function renderMaster(S = 1024) {
  const cv = makeCanvas(S);
  // 绿色渐变底
  const top = [47, 125, 79], bottom = [20, 70, 46];
  for (let y = 0; y < S; y++) {
    const t = y / S;
    const c = top.map((v, i) => Math.round(v + (bottom[i] - v) * t));
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      cv.buf[i] = c[0]; cv.buf[i + 1] = c[1]; cv.buf[i + 2] = c[2]; cv.buf[i + 3] = 255;
    }
  }
  const white = [255, 255, 255];
  const amber = [255, 212, 59];
  const lightGreen = [216, 243, 220];
  const leafGreen = [183, 228, 199];

  // 样方框（居中，占 60%）
  const m = S * 0.2;
  const f = S - m * 2;
  const lw = S * 0.014;
  thickLine(cv, m, m, m + f, m, lw, white, 0.95);
  thickLine(cv, m, m + f, m + f, m + f, lw, white, 0.95);
  thickLine(cv, m, m, m, m + f, lw, white, 0.95);
  thickLine(cv, m + f, m, m + f, m + f, lw, white, 0.95);
  // 三分网格
  const gw = S * 0.006;
  for (const k of [1, 2]) {
    const p = m + (f * k) / 3;
    thickLine(cv, p, m + lw, p, m + f - lw, gw, white, 0.35);
    thickLine(cv, m + lw, p, m + f - lw, p, gw, white, 0.35);
  }
  // 琥珀色四角标记
  const cm = S * 0.052, cw = S * 0.016;
  for (const [cx, cy] of [[m, m], [m + f, m], [m, m + f], [m + f, m + f]]) {
    fillRect(cv, cx - cm / 2, cy - cw / 2, cm, cw, amber);
    fillRect(cv, cx - cw / 2, cy - cm / 2, cw, cm, amber);
  }
  // 中心幼苗
  const cx = S / 2;
  thickLine(cv, cx, m + f * 0.62, cx, m + f * 0.34, S * 0.016, lightGreen, 1);
  fillEllipse(cv, cx - S * 0.055, m + f * 0.30, S * 0.075, S * 0.038, -0.5, leafGreen, 1);
  fillEllipse(cv, cx + S * 0.055, m + f * 0.26, S * 0.075, S * 0.038, 0.5, lightGreen, 1);
  return cv;
}

function downscale(cv, size) {
  const out = Buffer.alloc(size * size * 4);
  const ratio = cv.S / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const x0 = Math.floor(x * ratio), y0 = Math.floor(y * ratio);
      const x1 = Math.min(cv.S, Math.ceil((x + 1) * ratio));
      const y1 = Math.min(cv.S, Math.ceil((y + 1) * ratio));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * cv.S + xx) * 4;
          const af = cv.buf[i + 3] / 255;
          r += cv.buf[i] * af; g += cv.buf[i + 1] * af; b += cv.buf[i + 2] * af; a += af; n++;
        }
      const oi = (y * size + x) * 4;
      if (a > 0) {
        out[oi] = Math.round(r / a); out[oi + 1] = Math.round(g / a); out[oi + 2] = Math.round(b / a);
        out[oi + 3] = Math.round((a / n) * 255);
      }
    }
  }
  return out;
}

const master = renderMaster(1024);
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]]) {
  const png = encodePNG(size, size, downscale(master, size));
  fs.writeFileSync(path.join(OUT, name), png);
  console.log(`生成 public/icons/${name} (${png.length} bytes)`);
}
