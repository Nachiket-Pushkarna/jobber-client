import { describe, expect, it } from 'vitest';

import { loginUserSchema, registerUserSchema, resetPasswordSchema } from 'src/features/auth/schemes/auth.schema';
import { getAuthErrorMessage } from 'src/features/auth/utils/getAuthErrorMessage';
import { gigInfoSchema } from 'src/features/gigs/schemes/gig.schema';
import {
  ArrayOfEducationSchema, ArrayOfExperienceSchema, ArrayOfLanguagesSchema, ArrayOfSkillsSchema, personalInfoSchema
} from 'src/features/seller/schemes/seller.schema';

const validGig = {
  title: 'Build an accessible website',
  categories: 'Programming & Tech',
  description: 'I will build a responsive website.',
  coverImage: 'https://example.test/gig.png',
  expectedDelivery: '2 Days Delivery',
  basicDescription: 'One landing page',
  basicTitle: 'Starter',
  subCategories: ['Web Development'],
  tags: ['react'],
  price: 5
};

describe('account validation', () => {
  it('accepts a complete sign-in and rejects incomplete credentials', async () => {
    await expect(loginUserSchema.isValid({ username: 'BuyerOne', password: 'abcd' })).resolves.toBe(true);
    await expect(loginUserSchema.validate({ username: 'abc', password: '' }, { abortEarly: false }))
      .rejects.toMatchObject({
        errors: expect.arrayContaining([
          expect.objectContaining({ username: expect.any(String) }),
          expect.objectContaining({ password: expect.any(String) })
        ])
      });
  });

  const registration = {
    username: 'BuyerOne', password: 'abcd', email: 'buyer@example.test',
    country: 'India', profilePicture: 'https://example.test/avatar.png'
  };

  it('accepts all required sign-up fields', async () => {
    await expect(registerUserSchema.isValid(registration)).resolves.toBe(true);
  });

  it.each([['email', 'invalid-email'], ['country', 'Select Country'], ['profilePicture', '']])(
    'rejects an invalid sign-up %s', async (field, value) => {
      await expect(registerUserSchema.isValid({ ...registration, [field]: value })).resolves.toBe(false);
    }
  );

  it.each([
    ['pass', 'pass', true],
    ['abcdefghijkl', 'abcdefghijkl', true],
    ['abc', 'abc', false],
    ['abcdefghijklm', 'abcdefghijklm', false],
    ['pass', 'other', false],
    ['pass', '', false]
  ])('validates reset-password length and confirmation (%j / %j)', async (password, confirmPassword, isValid) => {
    await expect(resetPasswordSchema.isValid({ password, confirmPassword })).resolves.toBe(isValid);
  });

  it('uses a readable message for both RTK Query and ordinary errors', () => {
    expect(getAuthErrorMessage({ status: 401, data: { message: 'Invalid credentials' } }, 'Retry')).toBe('Invalid credentials');
    expect(getAuthErrorMessage(new Error('Network down'), 'Retry')).toBe('Network down');
    expect(getAuthErrorMessage({ data: { message: [] } }, 'Retry')).toBe('Retry');
    expect(getAuthErrorMessage(null, 'Retry')).toBe('Retry');
  });
});

describe('gig validation', () => {
  it('accepts a complete gig at the minimum price', async () => {
    await expect(gigInfoSchema.isValid(validGig)).resolves.toBe(true);
  });

  it.each([
    ['title', 'a'.repeat(81)], ['description', 'a'.repeat(1201)], ['basicTitle', 'a'.repeat(41)],
    ['basicDescription', 'a'.repeat(101)], ['categories', 'Select a category'], ['coverImage', ''],
    ['expectedDelivery', 'Expected delivery'], ['subCategories', []], ['tags', []], ['price', 4]
  ])('rejects an invalid %s', async (field, value) => {
    await expect(gigInfoSchema.isValid({ ...validGig, [field]: value })).resolves.toBe(false);
  });
});

describe('seller validation', () => {
  const personal = { fullName: 'Test Seller', description: 'I build websites', profilePicture: 'avatar.png', responseTime: '1 hour', oneliner: 'Web developer' };
  const experience = { title: 'Developer', company: 'Sample Studio', startDate: '2020', endDate: '2024', description: 'Frontend work' };
  const education = { title: 'B.Sc.', major: 'Computing', country: 'India', university: 'Sample University', year: '2020' };

  it('requires the seller profile name, description and picture', async () => {
    await expect(personalInfoSchema.isValid(personal)).resolves.toBe(true);
    await expect(personalInfoSchema.isValid({ ...personal, profilePicture: '' })).resolves.toBe(false);
  });

  it('validates experience and rejects the start-year placeholder', async () => {
    await expect(ArrayOfExperienceSchema.isValid([experience])).resolves.toBe(true);
    await expect(ArrayOfExperienceSchema.isValid([{ ...experience, startDate: 'Start Year' }])).resolves.toBe(false);
  });

  it('validates education and rejects the title placeholder', async () => {
    await expect(ArrayOfEducationSchema.isValid([education])).resolves.toBe(true);
    await expect(ArrayOfEducationSchema.isValid([{ ...education, title: 'Title' }])).resolves.toBe(false);
  });

  it('requires each skill to have a name', async () => {
    await expect(ArrayOfSkillsSchema.isValid(['React'])).resolves.toBe(true);
    await expect(ArrayOfSkillsSchema.isValid([''])).resolves.toBe(false);
  });

  it('requires a real language proficiency level', async () => {
    await expect(ArrayOfLanguagesSchema.isValid([{ language: 'Hindi', level: 'Fluent' }])).resolves.toBe(true);
    await expect(ArrayOfLanguagesSchema.isValid([{ language: 'Hindi', level: 'Level' }])).resolves.toBe(false);
  });
});
