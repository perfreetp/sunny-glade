import { Injectable } from '@angular/core';
import { DraftData } from '../models/schema.model';

const KEY_PREFIX = 'transect-draft:';

/** 草稿本地持久化(localStorage)。 */
@Injectable({ providedIn: 'root' })
export class DraftService {
  private key(templateId: string): string {
    return KEY_PREFIX + templateId;
  }

  save(draft: DraftData): void {
    try {
      localStorage.setItem(this.key(draft.templateId), JSON.stringify(draft));
    } catch (e) {
      console.warn('草稿保存失败(存储空间不足?)', e);
    }
  }

  load(templateId: string): DraftData | null {
    try {
      const raw = localStorage.getItem(this.key(templateId));
      return raw ? (JSON.parse(raw) as DraftData) : null;
    } catch {
      return null;
    }
  }

  clear(templateId: string): void {
    localStorage.removeItem(this.key(templateId));
  }
}
