import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { ExplorePage } from './pages/ExplorePage';
import { HomePage } from './pages/HomePage';
import { MyHobbiesPage } from './pages/MyHobbiesPage';
import { HobbySpaceDetailPage } from './pages/HobbySpaceDetailPage';
import { RecordDetailPage } from './pages/RecordDetailPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { MyCommunitiesPage } from './pages/MyCommunitiesPage';
import { CommunityDetailPage } from './pages/CommunityDetailPage';
import { LearningPage } from './pages/LearningPage';
import { JourneyDetailPage } from './pages/JourneyDetailPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { ProfilePage } from './pages/ProfilePage';
import { PostDetailPage } from './pages/PostDetailPage';
import { CreatePostPage } from './pages/CreatePostPage';
import { InboxPage } from './pages/InboxPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ChallengesPage } from './pages/ChallengesPage';
import { ChallengeDetailPage } from './pages/ChallengeDetailPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { SavedPage } from './pages/SavedPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';
import { NotFoundPage } from './pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-center text-sm text-muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-center text-sm text-muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin' && user.role !== 'moderator') {
    return <Navigate to="/home" replace />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/explore" element={<ExplorePage />} />
      <Route path="/explore/categories/:category" element={<ExplorePage />} />
      <Route path="/hobbies/:hobby" element={<ExplorePage />} />
      <Route path="/communities/:community" element={<CommunityDetailPage />} />
      <Route path="/challenges" element={<ChallengesPage />} />
      <Route path="/challenges/:challengeId" element={<ChallengeDetailPage />} />
      <Route path="/resources" element={<ResourcesPage />} />
      <Route path="/posts/:postId" element={<PostDetailPage />} />
      <Route path="/profile/:username" element={<ProfilePage />} />

      {/* Authenticated & Space Routes */}
      <Route path="/onboarding" element={<ProtectedRoute><OnboardingPage /></ProtectedRoute>} />
      <Route path="/home" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
      <Route path="/my-hobbies" element={<ProtectedRoute><MyHobbiesPage /></ProtectedRoute>} />
      <Route path="/my-hobbies/:spaceId" element={<HobbySpaceDetailPage />} />
      <Route path="/records/:recordId" element={<RecordDetailPage />} />
      <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
      <Route path="/my-communities" element={<ProtectedRoute><MyCommunitiesPage /></ProtectedRoute>} />
      <Route path="/learning" element={<ProtectedRoute><LearningPage /></ProtectedRoute>} />
      <Route path="/learning/:journeyId" element={<ProtectedRoute><JourneyDetailPage /></ProtectedRoute>} />
      <Route path="/discover" element={<ProtectedRoute><DiscoverPage /></ProtectedRoute>} />
      <Route path="/create-post" element={<ProtectedRoute><CreatePostPage /></ProtectedRoute>} />
      <Route path="/inbox" element={<ProtectedRoute><InboxPage /></ProtectedRoute>} />
      <Route path="/inbox/:conversationId" element={<ProtectedRoute><InboxPage /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
      <Route path="/saved" element={<ProtectedRoute><SavedPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      <Route path="/settings/:section" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

      {/* Admin Routes */}
      <Route path="/admin" element={<AdminRoute><AdminPage /></AdminRoute>} />
      <Route path="/admin/:section" element={<AdminRoute><AdminPage /></AdminRoute>} />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
