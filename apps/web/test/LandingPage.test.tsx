import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LandingPage from '@/app/(marketing)/page';

const mockGetCookie = vi.fn();

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => mockGetCookie(name),
  }),
}));

describe('LandingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders ViralLens gradient wave hero without grid checks for signed-out visitors', async () => {
    mockGetCookie.mockReturnValue(undefined);
    const ui = await LandingPage();
    const { container } = render(ui);

    expect(screen.getByRole('heading', { name: 'Answers you can trace.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create free account' })).toHaveAttribute(
      'href',
      '/signup',
    );
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');

    const heroSection = container.querySelector('main > section');
    expect(heroSection).not.toBeNull();
    expect(heroSection?.getAttribute('style') ?? '').toContain('--gradient-vl-hero-mesh');
    expect(heroSection?.getAttribute('style') ?? '').not.toContain('48px');
    expect(heroSection?.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Security & Privacy')).toBeInTheDocument();
    expect(screen.queryByText('01')).not.toBeInTheDocument();
    const footer = container.querySelector('footer');
    expect(footer?.className).toContain('--gradient-vl-blue-orange');

    const scrollSpy = vi.spyOn(Element.prototype, 'scrollIntoView');
    const ctaLink = screen.getByRole('link', { name: 'See how it works' });
    expect(ctaLink.className).toContain('text-white');
    fireEvent.click(ctaLink);
    expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    scrollSpy.mockRestore();
  });

  it('shows Open library CTAs when lens_session cookie is present', async () => {
    mockGetCookie.mockReturnValue({ value: 'active-session' });
    const ui = await LandingPage();
    render(ui);

    const libraryLinks = screen.getAllByRole('link', { name: 'Open library' });
    expect(libraryLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of libraryLinks) {
      expect(link).toHaveAttribute('href', '/library');
    }
  });
});
