import { fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import SellerCertificateFields from 'src/features/seller/components/add/components/SellerCertificateFields';
import SellerEducationFields from 'src/features/seller/components/add/components/SellerEducationFields';
import SellerExperienceFields from 'src/features/seller/components/add/components/SellerExperienceFields';
import SellerLanguagesFields from 'src/features/seller/components/add/components/SellerLanguagesFields';
import SellerSkillField from 'src/features/seller/components/add/components/SellerSkillField';
import SellerSocialLinksFields from 'src/features/seller/components/add/components/SellerSocialLinksFields';
import CertificateEditFields from 'src/features/seller/components/profile/components/overview/certifications/CertificateEditFields';
import EducationFields from 'src/features/seller/components/profile/components/overview/education/EducationFields';
import ExperienceFields from 'src/features/seller/components/profile/components/overview/experience/ExperienceFields';
import LanguageFields from 'src/features/seller/components/profile/components/overview/language/LanguageFields';
import SkillField from 'src/features/seller/components/profile/components/overview/skills/SkillField';
import SocialLinksEditField from 'src/features/seller/components/profile/components/overview/sociallinks/SocialLinksEditField';
import { SellerContext } from 'src/features/seller/context/SellerContext';
import type {
  ICertificate,
  IEducation,
  IExperience,
  ILanguage,
  ISellerDocument,
} from 'src/features/seller/interfaces/seller.interface';

const year = String(new Date().getFullYear() - 3);
const earlier = String(Number(year) - 2);
const showErrorToast = vi.hoisted(() => vi.fn());

vi.mock('src/shared/utils/utils.service', async (original) => ({
  ...(await original<typeof import('src/shared/utils/utils.service')>()),
  showErrorToast,
}));

function change(placeholder: string, value: string) {
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
}

function choose(button: string, item: string) {
  fireEvent.click(screen.getByRole('button', { name: button }));
  fireEvent.click(screen.getByText(item, { exact: true }));
}

function click(label: string) {
  fireEvent.click(screen.getByRole('button', { name: label }));
}

function Draft({ section }: { section: string }) {
  const [experience, setExperience] = useState<IExperience[]>([]);
  const [education, setEducation] = useState<IEducation[]>([]);
  const [certificate, setCertificate] = useState<ICertificate[]>([]);
  const [language, setLanguage] = useState<ILanguage[]>([]);
  const [skill, setSkill] = useState<string[]>([]);
  const [social, setSocial] = useState<string[]>([]);
  const forms: Record<string, [ReactElement, unknown[]]> = {
    experience: [
      <SellerExperienceFields experienceFields={experience} setExperienceFields={setExperience} />,
      experience,
    ],
    education: [
      <SellerEducationFields educationFields={education} setEducationFields={setEducation} />,
      education,
    ],
    certificate: [
      <SellerCertificateFields
        certificatesFields={certificate}
        setCertificatesFields={setCertificate}
      />,
      certificate,
    ],
    language: [
      <SellerLanguagesFields languageFields={language} setLanguageFields={setLanguage} />,
      language,
    ],
    skill: [<SellerSkillField skillsFields={skill} setSkillsFields={setSkill} />, skill],
    social: [<SellerSocialLinksFields socialFields={social} setSocialFields={setSocial} />, social],
  };
  const [form, rows] = forms[section];
  return (
    <>
      {form}
      <output aria-label="Profile draft">{JSON.stringify(rows)}</output>
    </>
  );
}

const profile: ISellerDocument = {
  fullName: 'Avi Rawat',
  description: 'Builds websites',
  country: 'India',
  oneliner: 'Frontend developer',
  responseTime: 2,
  experience: [
    {
      _id: 'experience-1',
      title: 'Engineer',
      company: 'Acme',
      startDate: earlier,
      endDate: year,
      currentlyWorkingHere: false,
      description: 'Built sites',
    },
  ],
  education: [
    {
      _id: 'education-1',
      university: 'Old College',
      major: 'Computing',
      title: 'B.Sc.',
      country: 'India',
      year,
    },
  ],
  certificates: [{ _id: 'certificate-1', name: 'Cloud Basics', from: 'Acme', year }],
  languages: [{ _id: 'language-1', language: 'English', level: 'Fluent' }],
  skills: ['HTML'],
  socialLinks: ['https://example.com/old'],
};

function draft() {
  return JSON.parse(screen.getByLabelText('Profile draft').textContent ?? '[]');
}

describe('seller onboarding fields', () => {
  it.each([
    ['experience', 'Company name', 'Acme', { company: 'Acme' }],
    ['education', 'University/College Name', 'Old College', { university: 'Old College' }],
    ['certificate', 'Certificate or Award', 'Cloud Basics', { name: 'Cloud Basics' }],
    ['language', 'Language', 'English', { language: 'English' }],
    ['skill', 'Skill E.g: Front End Developer', 'HTML', 'HTML'],
    ['social', 'Social media link', 'https://example.com/old', 'https://example.com/old'],
  ])(
    'edits and removes rows in %s while preserving the first row',
    (section, placeholder, value, expected) => {
      render(<Draft section={section} />);
      click('Add More');
      change(placeholder, value);
      click('Add More');
      expect(screen.getAllByPlaceholderText(placeholder)).toHaveLength(2);
      fireEvent.change(screen.getAllByPlaceholderText(placeholder)[1], {
        target: { value: 'Temporary entry' },
      });
      expect(draft()).toHaveLength(2);
      click('Delete');
      expect(draft()).toMatchObject([expected]);
      expect(screen.getByPlaceholderText(placeholder)).toHaveValue(value);
      expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    },
  );

  it('records experience dates and swaps the end year for Present for a current job', () => {
    render(<Draft section="experience" />);
    click('Add More');
    change('Title (E.g: CEO)', 'Engineer');
    change('Write description...', 'Built sites');
    choose('Start Year', earlier);
    choose('End Year', year);
    expect(draft()[0]).toMatchObject({
      title: 'Engineer',
      description: 'Built sites',
      startDate: earlier,
      endDate: year,
    });
    const current = screen.getByRole('checkbox');
    fireEvent.click(current);
    expect(draft()[0]).toMatchObject({ currentlyWorkingHere: true, endDate: 'Present' });
    fireEvent.click(current);
    expect(draft()[0]).toMatchObject({ currentlyWorkingHere: false, endDate: 'End Year' });
  });

  it('records country, degree, major and year in education', () => {
    render(<Draft section="education" />);
    click('Add More');
    choose('Country', 'India');
    choose('Title', 'B.Sc.');
    choose('Year', year);
    change('Major e.g: Computer Engineering', 'Computing');
    expect(draft()[0]).toEqual({
      country: 'India',
      title: 'B.Sc.',
      year,
      university: '',
      major: 'Computing',
    });
  });

  it('records the certificate issuer and year', () => {
    render(<Draft section="certificate" />);
    click('Add More');
    change('Certificate From (e.g: Google)', 'Acme');
    choose('Year', year);
    expect(draft()[0]).toMatchObject({ from: 'Acme', year });
  });

  it('records proficiency for the selected language row', () => {
    render(<Draft section="language" />);
    click('Add More');
    change('Language', 'French');
    choose('Level', 'Fluent');
    expect(draft()[0]).toEqual({ language: 'French', level: 'Fluent' });
  });
});

function showEditor(section: string, type: 'add' | 'edit') {
  const update = vi.fn();
  const close = vi.fn();
  const edit = type === 'edit';
  const forms: Record<string, ReactElement> = {
    experience: (
      <ExperienceFields
        type={type}
        selectedExperience={edit ? profile.experience?.[0] : undefined}
        setShowExperienceAddForm={close}
        setShowExperienceEditForm={close}
      />
    ),
    education: (
      <EducationFields
        type={type}
        selectedEducation={edit ? profile.education?.[0] : undefined}
        setShowEducationAddForm={close}
        setShowEducationEditForm={close}
      />
    ),
    certificates: (
      <CertificateEditFields
        type={type}
        selectedCertificate={edit ? profile.certificates?.[0] : undefined}
        setShowCertificateAddForm={close}
        setShowCertificateEditForm={close}
      />
    ),
    languages: (
      <LanguageFields
        type={type}
        selectedLanguage={edit ? profile.languages?.[0] : undefined}
        setShowLanguageAddForm={close}
        setShowLanguageEditForm={close}
      />
    ),
    skills: (
      <SkillField
        type={type}
        selectedSkill={edit ? profile.skills?.[0] : undefined}
        setShowSkillAddForm={close}
        setShowSkillEditForm={close}
      />
    ),
    socialLinks: (
      <SocialLinksEditField
        type={type}
        selectedLink={edit ? profile.socialLinks?.[0] : undefined}
        setShowSocialLinksAddForm={close}
        setShowSocialLinksEditForm={close}
      />
    ),
  };
  render(
    <SellerContext.Provider
      value={{ sellerProfile: profile, setSellerProfile: update, showEditIcons: true }}
    >
      {forms[section]}
    </SellerContext.Provider>,
  );
  return { update, close };
}

describe('seller profile editors', () => {
  it('prevents clearing the last language on a seller profile', () => {
    const { update, close } = showEditor('languages', 'edit');
    change('Language', '');
    click('Update');
    expect(showErrorToast).toHaveBeenCalledWith('You need to have at least one language.');
    expect(update).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it.each([
    ['experience', 'Company name', 'New Company', { company: 'New Company' }],
    ['education', 'University/College Name', 'New College', { university: 'New College' }],
    ['certificates', 'Certificate or Award', 'Advanced Cloud', { name: 'Advanced Cloud' }],
    ['languages', 'Language', 'French', { language: 'French' }],
    ['skills', 'Skill E.g: Front End Developer', 'CSS', 'CSS'],
    ['socialLinks', 'Social media link', 'https://example.com/new', 'https://example.com/new'],
  ])(
    'updates the existing %s entry without adding a duplicate',
    (section, field, value, expected) => {
      const { update, close } = showEditor(section, 'edit');
      change(field, value);
      click('Update');
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          [section]: [typeof expected === 'string' ? expected : expect.objectContaining(expected)],
        }),
      );
      expect(close).toHaveBeenCalledWith(false);
    },
  );

  it.each([
    ['skills', 'Skill E.g: Front End Developer', 'CSS', undefined, undefined, 'CSS'],
    [
      'socialLinks',
      'Social media link',
      'https://example.com/new',
      undefined,
      undefined,
      'https://example.com/new',
    ],
    [
      'languages',
      'Language',
      'French',
      '',
      'Conversational',
      { language: 'French', level: 'Conversational' },
    ],
  ] as const)('appends a new %s entry', (section, field, value, dropdown, option, expected) => {
    const { update, close } = showEditor(section, 'add');
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    change(field, value);
    if (option) choose(dropdown, option);
    click('Add');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ [section]: [...profile[section]!, expected] }),
    );
    expect(close).toHaveBeenCalledWith(false);
  });

  it('appends a certificate with the entered name, issuer and year', () => {
    const { update } = showEditor('certificates', 'add');
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    change('Certificate or Award', 'Advanced Cloud');
    change('Certificate From (e.g: Google)', 'Acme');
    choose('Year', year);
    click('Add');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        certificates: [
          ...profile.certificates!,
          expect.objectContaining({ name: 'Advanced Cloud', from: 'Acme', year }),
        ],
      }),
    );
  });

  it('appends education with the entered school, degree and graduation year', () => {
    const { update } = showEditor('education', 'add');
    change('University/College Name', 'New College');
    change('Major e.g: Computer Engineering', 'Design');
    choose('Country', 'India');
    choose('Title', 'B.A.');
    choose('Year', year);
    click('Add');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        education: [
          ...profile.education!,
          expect.objectContaining({
            university: 'New College',
            major: 'Design',
            title: 'B.A.',
            country: 'India',
            year,
          }),
        ],
      }),
    );
  });

  it('appends a current job with no fixed end date', () => {
    const { update } = showEditor('experience', 'add');
    change('Title (E.g: CEO)', 'Lead Engineer');
    change('Company name', 'New Company');
    change('Write description...', 'Leads a team');
    choose('Start Year', year);
    fireEvent.click(screen.getByRole('checkbox'));
    click('Add');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        experience: [
          ...profile.experience!,
          expect.objectContaining({
            title: 'Lead Engineer',
            startDate: year,
            endDate: 'Present',
            currentlyWorkingHere: true,
          }),
        ],
      }),
    );
  });

  it.each(['experience', 'education', 'certificates', 'languages', 'skills', 'socialLinks'])(
    'cancels edits to %s without changing the seller',
    (section) => {
      const { update, close } = showEditor(section, 'edit');
      click('Cancel');
      expect(close).toHaveBeenCalledWith(false);
      expect(update).not.toHaveBeenCalled();
    },
  );
});
