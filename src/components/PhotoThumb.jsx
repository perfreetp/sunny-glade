/** 从 IndexedDB 读取照片 Blob 并显示缩略图（离线可用） */
import { useEffect, useState } from 'react';
import * as db from '../lib/db.js';

export default function PhotoThumb({ photoId, className = '', alt = '地表照片', loading = 'lazy' }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let revoked = null;
    let alive = true;
    setUrl(null);
    if (!photoId) return;
    (async () => {
      const row = await db.getPhotoBlob(photoId);
      if (!alive || !row) return;
      const u = URL.createObjectURL(row.blob);
      revoked = u;
      setUrl(u);
    })();
    return () => {
      alive = false;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [photoId]);
  if (!url) return <div className={`record-thumb-placeholder ${className}`}>🏞</div>;
  return <img className={className || 'record-thumb'} src={url} alt={alt} loading={loading} />;
}
