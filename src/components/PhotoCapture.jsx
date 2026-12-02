/**
 * 地表照片采集：调起相机（capture="environment"）或相册选择，
 * 选中后立即把 Blob 写入 IndexedDB photos 表并回传 photoId —— 断网也能拍。
 */
import { useEffect, useRef, useState } from 'react';
import * as db from '../lib/db.js';
import { uid } from '../store.jsx';
import { Btn, ProgressBar } from './ui.jsx';
import { toast } from '../lib/bus.js';

function formatSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export default function PhotoCapture({ photoId, onChange, progress }) {
  const cameraRef = useRef(null);
  const albumRef = useRef(null);
  const [url, setUrl] = useState(null);
  const [meta, setMeta] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let revoked = null;
    let alive = true;
    (async () => {
      if (!photoId) {
        setUrl(null);
        setMeta(null);
        return;
      }
      const row = await db.getPhotoBlob(photoId);
      if (!alive || !row) return;
      const u = URL.createObjectURL(row.blob);
      revoked = u;
      setUrl(u);
      setMeta({ name: row.name, size: row.size, type: row.type });
    })();
    return () => {
      alive = false;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [photoId]);

  async function handleFile(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('请选择图片文件', 'error');
      return;
    }
    setBusy(true);
    try {
      const id = uid('photo');
      // 大照片在入库前可压缩到最长边 1600，降低分块上传流量（原图语义保留为 JPEG）
      const blob = await maybeCompress(file);
      await db.savePhotoBlob({ id, blob, name: file.name || `${id}.jpg`, type: blob.type || 'image/jpeg' });
      onChange(id);
      toast('地表照片已保存到本地库', 'success');
    } catch (e) {
      toast(`照片保存失败：${e.message}`, 'error');
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = '';
      if (albumRef.current) albumRef.current.value = '';
    }
  }

  function remove() {
    onChange(null);
  }

  const uploading = progress && progress.done < progress.total;

  return (
    <div className={`photo-capture ${photoId ? 'has-photo' : ''}`}>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input
        ref={albumRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {photoId && url ? (
        <div className="photo-preview-wrap">
          <img src={url} alt="地表照片预览" className="photo-preview" />
          <div className="photo-meta">
            <span className="photo-name" title={meta?.name}>{meta?.name || '地表照片'}</span>
            <span className="photo-size">{meta ? formatSize(meta.size) : ''}</span>
          </div>
          {progress && (
            <div className="photo-upload-progress">
              <div className="photo-upload-label">
                {uploading ? `分块上传中 ${progress.done}/${progress.total} 块` : `照片已分块上传（${progress.total} 块）`}
              </div>
              <ProgressBar value={progress.done} max={progress.total} tone={uploading ? 'amber' : 'green'} />
            </div>
          )}
          <div className="photo-actions">
            <Btn type="button" variant="secondary" size="sm" onClick={() => cameraRef.current?.click()} disabled={busy}>📷 重拍</Btn>
            <Btn type="button" variant="ghost" size="sm" onClick={() => albumRef.current?.click()} disabled={busy}>🖼 从相册选择</Btn>
            <Btn type="button" variant="danger-ghost" size="sm" onClick={remove} disabled={busy}>移除</Btn>
          </div>
        </div>
      ) : (
        <div className="photo-empty">
          <div className="photo-empty-icon">📷</div>
          <div className="photo-empty-text">
            {busy ? '正在处理照片…' : '尚未拍摄地表照片（必传）'}
          </div>
          <div className="photo-empty-actions">
            <Btn type="button" onClick={() => cameraRef.current?.click()} disabled={busy}>📷 拍照</Btn>
            <Btn type="button" variant="secondary" onClick={() => albumRef.current?.click()} disabled={busy}>从相册选择</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

/** 浏览器端压缩：最长边 ≤1600，JPEG 0.82；失败则回退原图 */
async function maybeCompress(file) {
  try {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
    const bmp = await createImageBitmap(file);
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    bmp.close?.();
    return blob || file;
  } catch {
    return file;
  }
}
