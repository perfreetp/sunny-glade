/**
 * 照片分块上传 + 断点续传。
 * 每块 256KiB；上传进度持久化到 photoJobs 表，
 * 中断/重试时先向服务端查询已收块，只补传缺失块。
 */

import * as db from './db.js';
import { api } from './api.js';
import { PHOTO_CHUNK_SIZE } from './domain.js';
import { bus, EVT } from './bus.js';

/**
 * 确保一张照片已完整上传。
 * @param {{id:string, blob:Blob, name?:string, type?:string}} photoRow
 * @param {(p:{done:number,total:number})=>void} [onProgress]
 */
export async function uploadPhotoWithResume(photoRow, onProgress) {
  const { id: photoId, blob } = photoRow;
  const chunkSize = PHOTO_CHUNK_SIZE;
  const totalChunks = Math.max(1, Math.ceil(blob.size / chunkSize));

  let job = await db.idbGet(db.STORES.photoJobs, photoId);
  if (!job) {
    job = {
      photoId,
      uploadId: null,
      totalChunks,
      chunkSize,
      doneChunks: [],
      status: 'idle', // idle | uploading | done | failed
      error: null,
      updatedAt: null,
    };
  }

  if (job.status === 'done' && job.uploadId) {
    onProgress?.({ done: totalChunks, total: totalChunks });
    return { photoId, uploadId: job.uploadId, resumed: false, skipped: true };
  }

  try {
    let received = new Set(Array.isArray(job.doneChunks) ? job.doneChunks : []);

    if (!job.uploadId) {
      const init = await api.photoInit({
        photoId,
        size: blob.size,
        chunkSize,
        totalChunks,
        name: photoRow.name || `${photoId}.jpg`,
        type: photoRow.type || blob.type || 'image/jpeg',
      });
      job.uploadId = init.uploadId;
      received = new Set(init.received || []);
    } else {
      // 断点续传：以服务端已落盘的块为准
      const st = await api.photoStatus(job.uploadId);
      received = new Set(st.received || []);
    }

    job.totalChunks = totalChunks;
    job.chunkSize = chunkSize;
    job.status = 'uploading';
    job.error = null;
    job.doneChunks = [...received];
    job.updatedAt = new Date().toISOString();
    await db.idbPut(db.STORES.photoJobs, job);
    onProgress?.({ done: received.size, total: totalChunks });
    bus.emit(EVT.PHOTO_PROGRESS, { photoId, done: received.size, total: totalChunks });

    for (let i = 0; i < totalChunks; i++) {
      if (received.has(i)) continue;
      const start = i * chunkSize;
      const end = Math.min(start + chunkSize, blob.size);
      const chunk = blob.slice(start, end, photoRow.type || 'application/octet-stream');
      await api.photoChunk(job.uploadId, i, chunk);
      received.add(i);
      job.doneChunks = [...received];
      job.updatedAt = new Date().toISOString();
      await db.idbPut(db.STORES.photoJobs, job); // 每块落库，杀页面也能续
      onProgress?.({ done: received.size, total: totalChunks });
      bus.emit(EVT.PHOTO_PROGRESS, { photoId, done: received.size, total: totalChunks });
    }

    const complete = await api.photoComplete(job.uploadId, {
      photoId,
      totalChunks,
      size: blob.size,
    });
    job.status = 'done';
    job.error = null;
    job.serverPhotoId = complete.photoId || photoId;
    job.updatedAt = new Date().toISOString();
    await db.idbPut(db.STORES.photoJobs, job);
    onProgress?.({ done: totalChunks, total: totalChunks });
    bus.emit(EVT.PHOTO_PROGRESS, { photoId, done: totalChunks, total: totalChunks });
    return { photoId, uploadId: job.uploadId, resumed: job.doneChunks.length < totalChunks, skipped: false };
  } catch (e) {
    job.status = 'failed';
    job.error = e.message;
    job.updatedAt = new Date().toISOString();
    await db.idbPut(db.STORES.photoJobs, job);
    bus.emit(EVT.PHOTO_PROGRESS, { photoId, done: job.doneChunks?.length || 0, total: totalChunks, error: e.message });
    throw e;
  }
}

/** 供冲突演练模拟“另一台设备上传它的照片” */
export async function uploadPhotoIdToServer(photoId) {
  const row = await db.getPhotoBlob(photoId);
  if (!row) throw new Error(`本地照片 ${photoId} 不存在`);
  // 演练用的 B 照片需要独立的上传会话：清掉可能存在的 job
  await db.idbDelete(db.STORES.photoJobs, photoId);
  const result = await uploadPhotoWithResume(row);
  return result;
}
