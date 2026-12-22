import { describe, expect, it, vi } from 'vitest';
import { IBEXOFT_CONTACT_PATH, IBEXOFT_PRIVACY_PATH, ibexoftUrl, jawaidUrl, legalUrl } from './links';
import { isPlayBuild } from './playBuild';

vi.mock('./playBuild', () => ({ isPlayBuild: vi.fn(() => false) }));

describe('ibexoftUrl', () => {
  it('tags the contact page with UTM parameters', () => {
    expect(ibexoftUrl(IBEXOFT_CONTACT_PATH, 'support', 'auth-signin')).toBe(
      'https://ibexoft.com/contact/?utm_source=dailywins&utm_medium=referral&utm_campaign=support&utm_content=auth-signin',
    );
  });

  it('tags the legal pages with the legal campaign', () => {
    expect(ibexoftUrl(IBEXOFT_PRIVACY_PATH, 'legal', 'page-footer')).toBe(
      'https://ibexoft.com/privacy-policy/?utm_source=dailywins&utm_medium=referral&utm_campaign=legal&utm_content=page-footer',
    );
  });

  it('tags the home page for credit links', () => {
    expect(ibexoftUrl('/', 'credit', 'profile')).toBe(
      'https://ibexoft.com/?utm_source=dailywins&utm_medium=referral&utm_campaign=credit&utm_content=profile',
    );
  });
});

describe('jawaidUrl', () => {
  it('tags the credit link with its placement', () => {
    expect(jawaidUrl('timeline')).toBe(
      'https://jawaid.dev/?utm_source=dailywins&utm_medium=referral&utm_campaign=credit&utm_content=timeline',
    );
  });
});

describe('legalUrl', () => {
  it('asks for the page without its site menu only inside the Google Play app', () => {
    expect(new URL(legalUrl(IBEXOFT_PRIVACY_PATH, 'profile')).searchParams.has('view')).toBe(false);
    vi.mocked(isPlayBuild).mockReturnValueOnce(true);
    expect(new URL(legalUrl(IBEXOFT_PRIVACY_PATH, 'profile')).searchParams.get('view')).toBe('app');
  });
});
