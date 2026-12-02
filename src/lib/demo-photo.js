/**
 * 生成演示用“地表照片”（Canvas 绘制的样方地表示意图像 Blob）。
 * 真实使用时由 <input capture="environment"> / 文件选择得到真实照片；
 * 种子数据用它让离线库、分块上传、冲突照片对比都有真实 Blob 可跑。
 */

function drawGround(ctx, w, h, palette, label, seed = 1) {
  // 土壤底色渐变
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, palette.soilTop);
  g.addColorStop(1, palette.soilBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // 随机但确定的斑块（伪随机，按 seed）
  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 2 + rnd() * 14;
    ctx.fillStyle = rnd() > 0.45 ? palette.veg : palette.stone;
    ctx.globalAlpha = 0.12 + rnd() * 0.25;
    ctx.beginPath();
    ctx.ellipse(x, y, r * (1 + rnd()), r * 0.6, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 草丛线条
  ctx.strokeStyle = palette.grass;
  ctx.lineWidth = 2;
  for (let i = 0; i < 160; i++) {
    const x = rnd() * w;
    const y = h * (0.25 + rnd() * 0.75);
    const len = 8 + rnd() * 22;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rnd() - 0.5) * 8, y - len * 0.6, x + (rnd() - 0.5) * 14, y - len);
    ctx.stroke();
  }

  // 样方框（白色四角标记 + 半透明框）
  const m = w * 0.16;
  const fw = w - m * 2;
  const fh = h - m * 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.strokeRect(m, m, fw, fh);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(m + fw / 3, m); ctx.lineTo(m + fw / 3, m + fh);
  ctx.moveTo(m + (fw * 2) / 3, m); ctx.lineTo(m + (fw * 2) / 3, m + fh);
  ctx.moveTo(m, m + fh / 3); ctx.lineTo(m + fw, m + fh / 3);
  ctx.moveTo(m, m + (fh * 2) / 3); ctx.lineTo(m + fw, m + (fh * 2) / 3);
  ctx.stroke();

  // 四角标记
  ctx.fillStyle = '#ffd43b';
  const c = 26;
  [[m, m], [m + fw, m], [m, m + fh], [m + fw, m + fh]].forEach(([x, y]) => {
    ctx.fillRect(x - c / 2, y - 4, c, 8);
    ctx.fillRect(x - 4, y - c / 2, 8, c);
  });

  // 标签条
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, h - 58, w, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 24, h - 29);
}

export async function makeDemoPhotoBlob(label, variant = 'A') {
  const w = 960;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const palettes = {
    A: { soilTop: '#8a6a45', soilBottom: '#5d4630', veg: '#5b8c3e', stone: '#9c9488', grass: '#3f6b2a' },
    B: { soilTop: '#7d5a3c', soilBottom: '#4a3524', veg: '#6f9440', stone: '#8f867a', grass: '#4a7328' },
    C: { soilTop: '#6e6258', soilBottom: '#433c36', veg: '#4f7a3a', stone: '#a7a29a', grass: '#38592a' },
  };
  drawGround(ctx, w, h, palettes[variant] || palettes.A, label, variant === 'B' ? 7 : variant === 'C' ? 13 : 3);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('canvas.toBlob 失败'));
    }, 'image/jpeg', 0.82);
  });
}

/** 读取 File/Blob 为可在 <img> 使用的 ObjectURL（调用方负责 revoke） */
export function blobToObjectUrl(blob) {
  return URL.createObjectURL(blob);
}
