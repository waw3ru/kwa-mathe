import { inject, Injectable } from '@angular/core';

import { SupabaseService } from './supabase.service';

export type MediaBucket = 'branding' | 'menu-images';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
];

@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly supa = inject(SupabaseService);

  async upload(bucket: MediaBucket, file: File, prefix: string) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new Error('Please choose a PNG, JPEG, WEBP, GIF or SVG image.');
    }
    if (file.size > MAX_BYTES) {
      throw new Error('Image must be smaller than 5 MB.');
    }

    const extension =
      file.name
        .split('.')
        .pop()
        ?.toLowerCase()
        .replace(/[^a-z0-9]/g, '') || 'png';
    const folder = prefix.replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'media';
    const path = `${folder}/${crypto.randomUUID()}.${extension}`;

    const { error } = await this.supa.client.storage
      .from(bucket)
      .upload(path, file, {
        cacheControl: '3600',
        contentType: file.type,
        upsert: false,
      });

    if (error) throw error;

    return this.supa.client.storage.from(bucket).getPublicUrl(path).data
      .publicUrl;
  }
}
