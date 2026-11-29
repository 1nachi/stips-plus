// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Question } from '../src/domain/models';
import { QuestionPage } from '../src/routes/QuestionPage';
import { SettingsProvider } from '../src/state/settings';
import * as repository from '../src/api/repository';

vi.mock('../src/api/repository', () => ({
  question: vi.fn(),
  answers: vi.fn(),
  answerRevisions: vi.fn(),
  deleteItem: vi.fn(),
  detachAnswer: vi.fn(),
  detachQuestion: vi.fn(),
  editAnswer: vi.fn(),
  editQuestion: vi.fn(),
  hideItem: vi.fn(),
  postAnswer: vi.fn(),
  reportItem: vi.fn(),
  sendFlower: vi.fn(),
  setFollowing: vi.fn(),
  setPinned: vi.fn(),
  suggestedTags: vi.fn(),
  vote: vi.fn(),
}));

const item: Question = {
  id: 123,
  title: 'Thread title',
  body: 'Some details',
  topics: ['money'],
  postedAt: null,
  answerCount: 0,
  pinCount: 0,
  channelId: 0,
  author: {
    nickname: 'Ada', userId: 7, photoStamp: null, anonymous: false, online: false,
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

describe('QuestionPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(repository.question).mockResolvedValue(item);
    vi.mocked(repository.answers).mockResolvedValue([]);
  });

  it('renders the thread after the question query resolves', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(
      <QueryClientProvider client={client}>
        <SettingsProvider>
          <MemoryRouter initialEntries={['/question/123']}>
            <Routes>
              <Route path="/question/:id" element={<QuestionPage />} />
            </Routes>
          </MemoryRouter>
        </SettingsProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { level: 2, name: 'Thread title' })).toBeTruthy();
    expect(screen.getByText('Some details')).toBeTruthy();
  });
});
