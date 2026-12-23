import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import LoginPage from './components/pages/LoginPage';
import DashboardPage from './components/pages/DashboardPage';
import ResetPasswordPage from './components/pages/ResetPasswordPage';
import AppErrorBoundary from './components/ui/AppErrorBoundary';
import { fetchApplications, fetchProfiles } from './services/dataService';
import { Application, Role, User } from './types';

const AppContent: React.FC = () => {
  const { user, session, loading: authLoading } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const [isResetPassword, setIsResetPassword] = useState(false);

  const loadData = useCallback(async () => {
    if (!session) return;
    setDataLoading(true);
    setDataError('');
    try {
      const [profiles, apps] = await Promise.all([fetchProfiles(), fetchApplications()]);
      setUsers(profiles);
      setApplications(apps);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load data.');
    } finally {
      setDataLoading(false);
    }
  }, [session]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.includes('type=recovery')) {
      setIsResetPassword(true);
    }
  }, []);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-brand-primary">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  if (isResetPassword) {
    return <ResetPasswordPage />;
  }

  if (!user) {
    return <LoginPage />;
  }

  if (dataLoading && users.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-brand-primary">
        <div className="text-white text-xl">Loading your dashboard...</div>
      </div>
    );
  }

  if (dataError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-brand-primary gap-4">
        <div className="text-white text-xl">Something went wrong loading your data.</div>
        <p className="text-brand-accent text-sm">{dataError}</p>
        <button
          onClick={loadData}
          className="px-4 py-2 bg-brand-secondary text-white font-semibold rounded-lg hover:bg-opacity-90 transition-colors"
        >
          Try again
        </button>
      </div>
    );
  }

  if (user.role !== Role.BROKER && user.role !== Role.CLIENT) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-brand-primary gap-4 px-6 text-center">
        <div className="text-white text-xl">Your account needs setup before the dashboard can open.</div>
        <p className="text-brand-accent text-sm">Please contact an administrator.</p>
      </div>
    );
  }

  const clientApplication = applications.find(app => app.clientId === user.id) ?? null;

  return (
    <div className="min-h-screen">
      <DashboardPage
        user={user}
        users={users}
        setUsers={setUsers}
        applications={applications}
        clientApplication={clientApplication}
        onUpdateApplications={setApplications}
        onReload={loadData}
      />
    </div>
  );
};

const App: React.FC = () => {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </AppErrorBoundary>
  );
};

export default App;
