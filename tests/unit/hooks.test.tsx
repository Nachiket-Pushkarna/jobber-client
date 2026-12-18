import { act, fireEvent, render, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { object, string } from 'yup';

import { useAuthSchema } from 'src/features/auth/hooks/useAuthSchema';
import type { ISignInPayload } from 'src/features/auth/interfaces/auth.interface';
import { loginUserSchema } from 'src/features/auth/schemes/auth.schema';
import useChatScrollToBottom from 'src/features/chat/hooks/useChatScrollToBottom';
import { useGigSchema } from 'src/features/gigs/hooks/useGigSchema';
import { gigInfoSchema } from 'src/features/gigs/schemes/gig.schema';
import { useCountDown } from 'src/features/order/hooks/useCountDown';
import { useSellerSchema } from 'src/features/seller/hooks/useSellerSchema';
import useDetectOutsideClick from 'src/shared/hooks/useDetectOutsideClick';

describe('frontend hooks', () => {
  it('ticks the delivery countdown and releases the timer on unmount', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const { result, unmount } = renderHook(() => useCountDown('2026-12-05T13:02:03Z'));

    expect(result.current).toEqual([1, 1, 2, 3]);
    act(() => vi.advanceTimersByTime(2000));
    expect(result.current).toEqual([1, 1, 2, 1]);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('uses a changed delivery deadline on the next tick', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const { result, rerender } = renderHook(useCountDown, { initialProps: '2026-12-04T13:00:00Z' });
    rerender('2026-12-04T14:00:00Z');
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toEqual([0, 1, 59, 59]);
  });

  it('closes an open dropdown on outside click and keeps inner clicks inside', () => {
    const container = document.createElement('div');
    const inside = document.createElement('button');
    container.appendChild(inside);
    document.body.appendChild(container);
    const { result, unmount } = renderHook(() => useDetectOutsideClick({ current: container }, true));
    try {
      fireEvent.click(inside);
      expect(result.current[0]).toBe(true);
      fireEvent.click(document.body);
      expect(result.current[0]).toBe(false);
    } finally {
      unmount();
      container.remove();
    }
  });

  it('scrolls chat when a message list changes', () => {
    const View = ({ messages }: { messages: string[] }) => {
      const ref = useChatScrollToBottom(messages);
      return <div ref={ref} role="log" />;
    };
    const { getByRole, rerender } = render(<View messages={[]} />);
    const viewport = getByRole('log');
    Object.defineProperties(viewport, {
      scrollHeight: { value: 120, configurable: true },
      clientHeight: { value: 30, configurable: true }
    });
    rerender(<View messages={['hello']} />);
    expect(viewport.scrollTop).toBe(90);
    viewport.scrollTop = 3;
    rerender(<View messages={['hello', 'new message']} />);
    expect(viewport.scrollTop).toBe(90);
  });

  it('reports sign-in validation errors and clears them after correction', async () => {
    const { result, rerender } = renderHook((userInfo: ISignInPayload) => useAuthSchema({ schema: loginUserSchema, userInfo }), {
      initialProps: { username: '', password: '' }
    });
    await act(async () => { await expect(result.current[0]()).resolves.toBe(false); });
    expect(result.current[1]).toEqual(expect.arrayContaining([
      expect.objectContaining({ username: expect.any(String) }),
      expect.objectContaining({ password: expect.any(String) })
    ]));
    rerender({ username: 'Buyer', password: 'example-only' });
    await act(async () => { await expect(result.current[0]()).resolves.toBe(true); });
    expect(result.current[1]).toEqual([]);
  });

  it('propagates unexpected errors from auth validation', async () => {
    const failure = new Error('Validation dependency failed');
    const schema = object({
      username: string().test('unexpected', () => { throw failure; })
    });
    const { result } = renderHook(() => useAuthSchema({ schema, userInfo: { username: 'Buyer' } }));
    await expect(result.current[0]()).rejects.toThrow(failure);
  });

  it('returns field errors for an invalid gig and clears them after correction', async () => {
    const gig = {
      title: 'Build a landing page', categories: 'Programming & Tech', description: 'One page',
      subCategories: ['Web development'], tags: ['React'], price: 4, coverImage: 'cover.png',
      expectedDelivery: '2 Days Delivery', basicTitle: 'Starter', basicDescription: 'Basic page'
    };
    const { result, rerender } = renderHook((gigInfo) => useGigSchema({ schema: gigInfoSchema, gigInfo }), { initialProps: gig });
    await act(async () => { await expect(result.current[0]()).resolves.toBe(false); });
    expect(result.current[1]).toContainEqual({ price: expect.any(String) });
    rerender({ ...gig, price: 5 });
    await act(async () => { await expect(result.current[0]()).resolves.toBe(true); });
    expect(result.current[1]).toEqual([]);
  });

  it('validates seller profile sections together and isolates section errors', async () => {
    const onboarding = {
      personalInfo: {
        fullName: 'Test Seller', description: 'Frontend developer', profilePicture: 'avatar.png',
        responseTime: '1 hour', oneliner: 'I make websites'
      },
      experienceFields: [],
      educationFields: [],
      languageFields: [],
      skillsFields: ['']
    };
    const { result, rerender } = renderHook(useSellerSchema, { initialProps: onboarding });
    await act(async () => { await expect(result.current[0]()).resolves.toBe(false); });
    expect(result.current[1]).toEqual([]);
    expect(result.current[4]).toEqual(['Please add at least 1 skill']);
    rerender({ ...onboarding, skillsFields: ['React'] });
    await act(async () => { await expect(result.current[0]()).resolves.toBe(true); });
    expect(result.current[4]).toEqual([]);
  });

  it('reports invalid personal, experience, education and language fields in their own sections', async () => {
    const { result } = renderHook(() => useSellerSchema({
      personalInfo: {
        fullName: '', description: 'Frontend developer', profilePicture: 'avatar.png',
        responseTime: '1 hour', oneliner: 'I make websites'
      },
      experienceFields: [{ title: 'Developer', company: '', startDate: '2020', endDate: '2024', description: 'Frontend', currentlyWorkingHere: false }],
      educationFields: [{ title: 'B.Sc.', major: 'Computing', country: 'Country', university: 'Sample University', year: '2020' }],
      skillsFields: ['React'],
      languageFields: [{ language: 'Hindi', level: 'Level' }]
    }));
    await act(async () => { await expect(result.current[0]()).resolves.toBe(false); });
    expect(result.current[1]).toContainEqual({ fullName: expect.any(String) });
    expect(result.current[2]).toContainEqual({ company: expect.any(String) });
    expect(result.current[3]).toContainEqual({ country: expect.any(String) });
    expect(result.current[4]).toEqual([]);
    expect(result.current[5]).toContainEqual({ level: expect.any(String) });
  });
});
