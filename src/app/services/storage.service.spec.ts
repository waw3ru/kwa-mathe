import { TestBed } from '@angular/core/testing';

import { StorageService } from './storage.service';
import { SupabaseService } from './supabase.service';

describe('StorageService', () => {
  let service: StorageService;
  let uploadSpy: jasmine.Spy;
  let getPublicUrlSpy: jasmine.Spy;
  let fromSpy: jasmine.Spy;

  beforeEach(() => {
    uploadSpy = jasmine.createSpy('upload').and.resolveTo({ error: null });
    getPublicUrlSpy = jasmine.createSpy('getPublicUrl').and.returnValue({
      data: { publicUrl: 'https://cdn.example.com/menu/pic.png' },
    });
    fromSpy = jasmine.createSpy('from').and.returnValue({
      upload: uploadSpy,
      getPublicUrl: getPublicUrlSpy,
    });

    TestBed.configureTestingModule({
      providers: [
        StorageService,
        {
          provide: SupabaseService,
          useValue: { client: { storage: { from: fromSpy } } },
        },
      ],
    });
    service = TestBed.inject(StorageService);
  });

  it('rejects disallowed MIME types', async () => {
    const file = new File(['abc'], 'notes.txt', { type: 'text/plain' });
    await expectAsync(
      service.upload('menu-images', file, 'mains')
    ).toBeRejectedWithError(
      'Please choose a PNG, JPEG, WEBP, GIF or SVG image.'
    );
    expect(uploadSpy).not.toHaveBeenCalled();
  });

  it('rejects files larger than 5 MB', async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', {
      type: 'image/png',
    });
    await expectAsync(
      service.upload('branding', big, 'logo')
    ).toBeRejectedWithError('Image must be smaller than 5 MB.');
    expect(uploadSpy).not.toHaveBeenCalled();
  });

  it('uploads valid image with sanitized folder and returns publicUrl', async () => {
    const file = new File(['png'], 'Photo.PNG', { type: 'image/png' });
    const url = await service.upload('menu-images', file, 'Main Dishes!!');

    expect(url).toBe('https://cdn.example.com/menu/pic.png');
    expect(fromSpy).toHaveBeenCalledWith('menu-images');
    const [path, uploadedFile, opts] = uploadSpy.calls.mostRecent().args;
    expect(path).toMatch(/^maindishes\/[a-z0-9-]+\.png$/);
    expect(uploadedFile).toBe(file);
    expect(opts).toEqual({
      cacheControl: '3600',
      contentType: 'image/png',
      upsert: false,
    });
  });

  it('rethrows Supabase upload errors', async () => {
    const err = new Error('Storage error');
    uploadSpy.and.resolveTo({ error: err });
    const file = new File(['png'], 'ok.png', { type: 'image/png' });

    await expectAsync(
      service.upload('branding', file, 'logo')
    ).toBeRejectedWith(err);
  });
});
