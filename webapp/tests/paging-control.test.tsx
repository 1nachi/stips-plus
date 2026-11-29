// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PagingControl } from '../src/components/ui';
import { SettingsProvider } from '../src/state/settings';

class EagerObserver {
  constructor(private readonly callback: IntersectionObserverCallback) {}

  observe() {
    this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }

  unobserve() {}
  disconnect() {}
}

describe('PagingControl', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('IntersectionObserver', EagerObserver);
  });

  it('loads the next page automatically when the sentinel appears', async () => {
    const fetchNextPage = vi.fn(async () => {});
    render(
      <SettingsProvider>
        <PagingControl query={{ hasNextPage: true, isFetchingNextPage: false, fetchNextPage }} />
      </SettingsProvider>,
    );

    await waitFor(() => expect(fetchNextPage).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows a manual button when automatic loading is turned off', async () => {
    localStorage.setItem('stipsplus.settings', JSON.stringify({ lang: 'en', autoLoad: false }));
    const fetchNextPage = vi.fn(async () => {});
    render(
      <SettingsProvider>
        <PagingControl query={{ hasNextPage: true, isFetchingNextPage: false, fetchNextPage }} />
      </SettingsProvider>,
    );

    const button = screen.getByRole('button', { name: 'Load more' });
    fireEvent.click(button);
    await waitFor(() => expect(fetchNextPage).toHaveBeenCalledTimes(1));
  });

  it('offers a retry instead of looping after a failed automatic load', () => {
    localStorage.setItem('stipsplus.settings', JSON.stringify({ lang: 'en' }));
    const fetchNextPage = vi.fn(async () => {});
    render(
      <SettingsProvider>
        <PagingControl query={{ hasNextPage: true, isFetchingNextPage: false, isError: true, fetchNextPage }} />
      </SettingsProvider>,
    );

    expect(screen.getByRole('button', { name: 'Again' })).toBeTruthy();
    expect(fetchNextPage).not.toHaveBeenCalled();
  });
});
