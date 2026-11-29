import { useRef } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useSettings } from './state/settings';
import { AppShell } from './components/AppShell';
import { HomePage } from './routes/HomePage';
import { FeedsPage } from './routes/FeedsPage';
import { PenPalsPage } from './routes/PenPalsPage';
import { ChatsPage, ConversationPage } from './routes/ChatPages';
import { ProfilePage, UserProfilePage } from './routes/ProfilePages';
import { QuestionPage } from './routes/QuestionPage';
import { AskPage } from './routes/AskPage';
import { SignInPage } from './routes/SignInPage';
import { NotificationsPage } from './routes/NotificationsPage';
import { SettingsPage } from './routes/SettingsPage';
import { TopicPage } from './routes/TopicPage';
import { MyListPage } from './routes/MyListPage';

export function App() {
  const { settings } = useSettings();
  const start = useRef(settings.startTab);

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={
          start.current === 'feeds' ? <Navigate to="/feeds" replace /> :
          start.current === 'chats' ? <Navigate to="/chats" replace /> :
          start.current === 'profile' ? <Navigate to="/profile" replace /> : <HomePage />
        } />
        <Route path="/feeds" element={<FeedsPage />} />
        <Route path="/penpals" element={<PenPalsPage />} />
        <Route path="/chats" element={<ChatsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>
      <Route path="/question/:id" element={<QuestionPage />} />
      <Route path="/user/:id" element={<UserProfilePage />} />
      <Route path="/topic/:name" element={<TopicPage />} />
      <Route path="/ask" element={<AskPage />} />
      <Route path="/signin" element={<SignInPage />} />
      <Route path="/notifications" element={<NotificationsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/conversation/:userId" element={<ConversationPage />} />
      <Route path="/mylist/:kind" element={<MyListPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
