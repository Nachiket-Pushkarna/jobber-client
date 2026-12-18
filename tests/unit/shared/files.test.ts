import { describe, expect, it, vi } from 'vitest';

import {
  checkFile, checkImage, checkImageSize, checkUrlExtension, fileType, readAsBase64, validateImage
} from 'src/shared/utils/image.utils.service';

const file = (name: string, type: string, size: number) => {
  const document = new File(['hello'], name, { type });
  Object.defineProperty(document, 'size', { value: size });
  return document;
};

describe('file validation', () => {
  it.each(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])('accepts a %s image', (type) => {
    expect(validateImage(file('cover', type, 5), 'image')).toBe(true);
  });

  it('keeps video and image MIME types separate', () => {
    const video = file('clip.mp4', 'video/mp4', 5);
    expect(validateImage(video, 'video')).toBe(true);
    expect(validateImage(video, 'image')).toBe(false);
  });

  it('enforces the image limit at the exact byte boundary', () => {
    expect(checkImageSize(file('cover.png', 'image/png', 50_000_000), 'image')).toBe('');
    expect(checkImageSize(file('cover.png', 'image/png', 50_000_001), 'image')).toBe('File is too large.');
  });

  it('identifies the rejected image by name', () => {
    expect(checkImageSize(file('report.pdf', 'application/pdf', 5), 'image')).toBe('File report.pdf not accepted');
  });

  it('blocks an unsupported cover image and explains the rejection', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    expect(checkImage(file('report.pdf', 'application/pdf', 5), 'image')).toBe(false);
    expect(alert).toHaveBeenCalledExactlyOnceWith('File report.pdf not accepted');
  });

  it('rejects an oversized cover image before upload', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    expect(checkImage(file('cover.png', 'image/png', 50_000_001), 'image')).toBe(false);
    expect(alert).toHaveBeenCalledWith('File is too large.');
    expect(checkImage(file('cover.png', 'image/png', 5), 'image')).toBe(true);
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('accepts a PDF, ZIP and video attachment at the stated limit', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    for (const name of ['report.pdf', 'project.zip', 'walkthrough.mp4']) {
      expect(checkFile(file(name, '', 1_000_000_000))).toBe(false);
    }
    expect(alert).not.toHaveBeenCalled();
  });

  it('flags attachments above one GB and unsupported extensions', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    expect(checkFile(file('report.pdf', '', 1_000_000_001))).toBe(true);
    expect(checkFile(file('program.exe', '', 5))).toBe(true);
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['webp', 'image'], ['pdf', 'pdf'], ['mp4', 'video'], ['zip', 'zip'], ['exe', '']
  ])('maps .%s to the appropriate preview type', (extension, type) => {
    expect(checkUrlExtension(extension)).toBe(type);
  });

  it('uses the last suffix in a filename with several dots', () => {
    expect(fileType(file('design.final.zip', 'application/zip', 5))).toBe('zip');
  });

  it('returns a Base64 data URL with the correct MIME prefix and bytes', async () => {
    const attachment = new File(['hello'], 'message.txt', { type: 'text/plain' });
    await expect(readAsBase64(attachment)).resolves.toBe('data:text/plain;base64,aGVsbG8=');
  });

  it('rejects when the browser cannot read an attachment', async () => {
    const error = new ProgressEvent('error');
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
      this.dispatchEvent(error);
    });
    await expect(readAsBase64(new File(['hello'], 'message.txt'))).rejects.toBe(error);
  });
});
