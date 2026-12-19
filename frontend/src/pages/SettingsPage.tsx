import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { UserSummary } from '../types';

export function SettingsPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const tab = section || 'profile';

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data.data,
  });

  const { data: blockedUsers = [] } = useQuery<UserSummary[]>({
    queryKey: ['blocked-users'],
    queryFn: async () => (await api.get('/users/me/blocked')).data.data,
    enabled: tab === 'privacy',
  });

  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [allowMessages, setAllowMessages] = useState('everyone');
  const [notifyLikes, setNotifyLikes] = useState(true);
  const [notifyComments, setNotifyComments] = useState(true);
  const [notifyFollowers, setNotifyFollowers] = useState(true);
  const [notifyMessages, setNotifyMessages] = useState(true);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (!settings) return;
    setFullName(settings.full_name || '');
    setBio(settings.bio || '');
    setLocation(settings.location || '');
    setVisibility(settings.profile_visibility || 'public');
    setAllowMessages(settings.allow_messages_from || 'everyone');
    setNotifyLikes(Boolean(settings.notify_likes));
    setNotifyComments(Boolean(settings.notify_comments));
    setNotifyFollowers(Boolean(settings.notify_followers));
    setNotifyMessages(Boolean(settings.notify_messages));
  }, [settings]);

  const saveSettings = useMutation({
    mutationFn: async () =>
      api.put('/settings', {
        full_name: fullName,
        bio,
        location,
        profile_visibility: visibility,
        allow_messages_from: allowMessages,
        notify_likes: notifyLikes,
        notify_comments: notifyComments,
        notify_followers: notifyFollowers,
        notify_messages: notifyMessages,
      }),
    onSuccess: async () => {
      await refreshUser();
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      setStatusMsg('Settings saved.');
      setTimeout(() => setStatusMsg(''), 2500);
    },
  });

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put('/settings/password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setStatusMsg('Password updated.');
    } catch (err) {
      setStatusMsg(getApiError(err));
    }
  };

  const unblockMutation = useMutation({
    mutationFn: async (username: string) => api.delete(`/users/${username}/block`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['blocked-users'] }),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
            Preferences
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
            Settings
          </h1>
        </div>

        <Tabs
          tabs={[
            { id: 'profile', label: 'Profile' },
            { id: 'privacy', label: 'Privacy' },
            { id: 'notifications', label: 'Notifications' },
            { id: 'security', label: 'Security' },
          ]}
          active={tab}
          onChange={(id) => navigate(`/settings/${id}`)}
        />

        {statusMsg && (
          <div className="rounded-xl border border-edge bg-paper px-4 py-2.5 text-xs font-bold text-ink">
            {statusMsg}
          </div>
        )}

        {tab === 'profile' && (
          <Card className="space-y-4 p-6">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Full name</label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Bio</label>
              <Textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Location</label>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <Button variant="primary" onClick={() => saveSettings.mutate()}>
              Save profile
            </Button>
          </Card>
        )}

        {tab === 'privacy' && (
          <Card className="space-y-5 p-6">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Profile visibility</label>
              <Select value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                <option value="public">Public</option>
                <option value="followers">Followers only</option>
                <option value="private">Private</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                Who can message you
              </label>
              <Select value={allowMessages} onChange={(e) => setAllowMessages(e.target.value)}>
                <option value="everyone">Everyone</option>
                <option value="following">People I follow</option>
                <option value="none">No one</option>
              </Select>
            </div>
            <Button variant="primary" onClick={() => saveSettings.mutate()}>
              Save privacy settings
            </Button>

            <div className="border-t border-edge pt-4">
              <h3 className="font-bold text-ink">Blocked users</h3>
              {blockedUsers.length === 0 ? (
                <p className="mt-1 text-sm text-muted">No blocked users.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {blockedUsers.map((b) => (
                    <div key={b.id} className="flex items-center justify-between">
                      <span className="text-sm font-medium">@{b.username}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => unblockMutation.mutate(b.username)}
                      >
                        Unblock
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        )}

        {tab === 'notifications' && (
          <Card className="space-y-4 p-6">
            {[
              ['Likes on your posts', notifyLikes, setNotifyLikes],
              ['Comments & replies', notifyComments, setNotifyComments],
              ['New followers', notifyFollowers, setNotifyFollowers],
              ['Direct messages', notifyMessages, setNotifyMessages],
            ].map(([label, val, setter]) => (
              <label key={String(label)} className="flex items-center justify-between text-sm font-medium">
                <span>{String(label)}</span>
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                />
              </label>
            ))}
            <Button variant="primary" onClick={() => saveSettings.mutate()}>
              Save preferences
            </Button>
          </Card>
        )}

        {tab === 'security' && (
          <Card className="p-6">
            <form onSubmit={changePassword} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">Current password</label>
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">New password</label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
              <Button type="submit" variant="primary">
                Update password
              </Button>
            </form>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
