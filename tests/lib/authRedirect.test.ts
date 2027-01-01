import { describe, it, expect } from 'vitest';
import { getSafeRedirectPath } from '../../src/lib/authRedirect';

describe('getSafeRedirectPath auth-page loops', () => {
  it('blocks exact auth routes', () => {
    expect(getSafeRedirectPath('/login')).toBe('/dashboard');
    expect(getSafeRedirectPath('/signup?next=/dashboard')).toBe('/dashboard');
  });

  // React Router matches routes case-insensitively and ignores trailing
  // slashes, so these all land back on the auth page after sign-in.
  it('blocks auth routes with trailing slashes', () => {
    expect(getSafeRedirectPath('/login/')).toBe('/dashboard');
    expect(getSafeRedirectPath('/login//')).toBe('/dashboard');
    expect(getSafeRedirectPath('/verify-email/?email=a@b.c')).toBe('/dashboard');
  });

  it('blocks auth routes with different casing', () => {
    expect(getSafeRedirectPath('/LOGIN')).toBe('/dashboard');
    expect(getSafeRedirectPath('/SignUp/')).toBe('/dashboard');
    expect(getSafeRedirectPath('/Forgot-Password')).toBe('/dashboard');
  });

  it('still allows normal internal paths, including lookalikes', () => {
    expect(getSafeRedirectPath('/dashboard')).toBe('/dashboard');
    expect(getSafeRedirectPath('/roadmap/upsc-cse?tab=videos')).toBe(
      '/roadmap/upsc-cse?tab=videos'
    );
    expect(getSafeRedirectPath('/login-help')).toBe('/login-help');
    expect(getSafeRedirectPath('/courses/jee-main/')).toBe('/courses/jee-main/');
  });

  it('still blocks external and protocol-relative targets', () => {
    expect(getSafeRedirectPath('//evil.example')).toBe('/dashboard');
    expect(getSafeRedirectPath('https://evil.example')).toBe('/dashboard');
    expect(getSafeRedirectPath(null)).toBe('/dashboard');
  });
});
