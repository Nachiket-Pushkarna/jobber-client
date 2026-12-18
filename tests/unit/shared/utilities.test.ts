import axios from 'axios';
import { toast } from 'react-toastify';
import { describe, expect, it, vi } from 'vitest';

import {
  applicationLogout, bytesToSize, categories, countriesList, degreeList, deleteFromLocalStorage, downloadFile, expectedGigDelivery,
  firstLetterUppercase, generateRandomNumber, getDataFromLocalStorage, getDataFromSessionStorage, getFileBlob,
  isFetchBaseQueryError, languageLevel, lowerCase, orderTypes, rating, reactQuillUtils, replaceAmpersandAndDashWithSpace, replaceAmpersandWithSpace,
  replaceDashWithSpaces, replaceSpacesWithDash, saveToLocalStorage, saveToSessionStorage, sellerOrderList,
  shortenLargeNumbers, showErrorToast, showSuccessToast, yearsList
} from 'src/shared/utils/utils.service';

describe('shared formatting', () => {
  it('normalizes names and gig slugs', () => {
    expect(lowerCase('Avi Rawat')).toBe('avi rawat');
    expect(firstLetterUppercase('LANDING PAGE')).toBe('Landing page');
    expect(replaceSpacesWithDash('Web/App Design')).toBe('web-app-design');
    expect(replaceDashWithSpaces('web-app-design')).toBe('web app design');
    expect(replaceAmpersandWithSpace('Music&Audio')).toBe('MusicAudio');
    expect(replaceAmpersandAndDashWithSpace('music-&-audio')).toBe('music   audio');
  });

  it.each([[0, 'n/a'], [1, '1 Bytes'], [1024, '1.0 KB'], [1572864, '1.5 MB']])(
    'formats %i bytes', (bytes, expected) => expect(bytesToSize(bytes)).toBe(expected)
  );

  it('formats rating and traffic counts for display', () => {
    expect(rating(4.76)).toBe(4.8);
    expect(rating(0)).toBe(0);
    expect(shortenLargeNumbers(3000)).toBe('3K');
    expect(shortenLargeNumbers(undefined)).toBe('0');
  });

  it('provides profile and gig form options', () => {
    expect(categories()).toContain('Programming & Tech');
    expect(expectedGigDelivery()).toContain('2 Days Delivery');
    expect(countriesList()).toContain('India');
    expect(degreeList()).toContain('Certificate');
    expect(languageLevel()).toContain('Fluent');
    expect(reactQuillUtils().formats).toEqual(['bold', 'italic', 'list', 'bullet']);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-01T12:00:00'));
    expect(yearsList(2)).toEqual(['2026', '2025', '2024']);
  });

  it('generates order-number digits with a nonzero first digit', () => {
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0).mockReturnValueOnce(0.999999);
    expect(generateRandomNumber(3)).toBe(100);
    expect(generateRandomNumber(3)).toBe(999);
  });
});

describe('session and order helpers', () => {
  it('round-trips JSON from local storage and handles a removed key', () => {
    saveToLocalStorage('invoice', JSON.stringify({ paid: true }));
    expect(getDataFromLocalStorage('invoice')).toEqual({ paid: true });
    deleteFromLocalStorage('invoice');
    expect(getDataFromLocalStorage('invoice')).toBeNull();
  });

  it('stores the current username and login flag separately', () => {
    saveToSessionStorage('true', JSON.stringify('Buyer'));
    expect(getDataFromSessionStorage('isLoggedIn')).toBe(true);
    expect(getDataFromSessionStorage('loggedInuser')).toBe('Buyer');
    expect(getDataFromSessionStorage('missing')).toBeNull();
  });

  it('clears the session and seller-mode data when a user logs out', () => {
    const dispatch = vi.fn();
    const navigate = vi.fn();
    saveToSessionStorage('true', JSON.stringify('Buyer'));
    saveToLocalStorage('becomeASeller', 'true');
    applicationLogout(dispatch, navigate);
    expect(dispatch).toHaveBeenCalledTimes(4);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'logout/logout' }));
    expect(getDataFromSessionStorage('isLoggedIn')).toBe(false);
    expect(getDataFromSessionStorage('loggedInuser')).toBe('');
    expect(getDataFromLocalStorage('becomeASeller')).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('uses the correct toast variant for successful and failed requests', () => {
    const success = vi.spyOn(toast, 'success').mockReturnValue('success-id');
    const error = vi.spyOn(toast, 'error').mockReturnValue('error-id');
    showSuccessToast('Saved');
    showErrorToast('Could not save');
    expect(success).toHaveBeenCalledWith('Saved', expect.objectContaining({ autoClose: 3000 }));
    expect(error).toHaveBeenCalledWith('Could not save', expect.objectContaining({ autoClose: 3000 }));
  });

  it('filters and counts order statuses independently of case', () => {
    const orders = [
      { status: 'In Progress', orderId: 'A' },
      { status: 'completed', orderId: 'B' },
      { status: 'cancelled', orderId: 'C' }
    ] as Parameters<typeof orderTypes>[1];
    expect(orderTypes('in progress', orders)).toBe(1);
    expect(orderTypes('completed', [])).toBe(0);
    expect(sellerOrderList('CANCELLED', orders)).toEqual([orders[2]]);
  });

  it('recognizes HTTP response-shaped errors', () => {
    expect(isFetchBaseQueryError({ status: 404, data: { message: 'Missing' } })).toBe(true);
    expect(isFetchBaseQueryError({ status: 404 })).toBe(false);
    expect(isFetchBaseQueryError(null)).toBe(false);
  });

  it('requests a Blob when downloading an attachment', async () => {
    const blob = new Blob(['content']);
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: blob });
    await expect(getFileBlob('https://example.test/attachment')).resolves.toEqual({ data: blob });
    expect(get).toHaveBeenCalledWith('https://example.test/attachment', { responseType: 'blob' });
  });

  it('clicks a temporary anchor with the filename and removes it', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.href).toBe('blob:example-invoice');
      expect(this.download).toBe('invoice.pdf');
      expect(this.isConnected).toBe(true);
    });
    downloadFile('blob:example-invoice', 'invoice.pdf');
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download]')).toBeNull();
  });
});
