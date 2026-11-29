// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Question } from '../src/domain/models';
import { TopicPage } from '../src/routes/TopicPage';
import { SettingsProvider } from '../src/state/settings';
import * as repository from '../src/api/repository';

vi.mock('../src/api/repository', () => ({
  feedPage: vi.fn(),
  searchUsers: vi.fn(),
}));

const question: Question = {
  id: 9,
  title: 'Tagged question',
  body: '',
  topics: ['hello'],
  postedAt: null,
  answerCount: 0,
  pinCount: 0,
  channelId: 0,
  author: {
    nickname: 'Anonymous', userId: null, photoStamp: null, anonymous: true, online: false,
    branding: null, highlightName: false, platform: false,
  },
  cover: null,
  link: null,
  userPinned: false,
  canEdit: false,
  canDelete: false,
  isOwner: false,
  canReport: false,
};

describe('global search results', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(repository.feedPage).mockResolvedValue([question]);
    vi.mocked(repository.searchUsers).mockResolvedValue([{
      nickname: 'Ada', userId: 7, photoStamp: null, anonymous: false, online: false,
      branding: null, highlightName: false, platform: false,
    }]);
  });

  it('shows tagged questions and matching people on the same results page', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(
      <QueryClientProvider client={client}>
        <SettingsProvider>
          <MemoryRouter initialEntries={['/topic/hello']}>
            <Routes>
              <Route path="/topic/:name" element={<TopicPage />} />
            </Routes>
          </MemoryRouter>
        </SettingsProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Tagged question' })).toBeTruthy();
    expect(await screen.findByText('Ada')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Ada/ })).toBeTruthy();
    await waitFor(() => expect(repository.searchUsers).toHaveBeenCalledWith('hello'));
  });
});
