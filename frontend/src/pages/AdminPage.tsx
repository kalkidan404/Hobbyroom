import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { Tabs } from '../components/ui/Tabs';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { Category, Community, Hobby } from '../types';

export function AdminPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const tab = section || 'overview';

  const [newCat, setNewCat] = useState('');
  const [newHobby, setNewHobby] = useState('');
  const [newHobbyCat, setNewHobbyCat] = useState('');
  const [newComm, setNewComm] = useState('');
  const [newCommHobby, setNewCommHobby] = useState('');

  const { data: stats } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => (await api.get('/admin/stats')).data.data,
  });

  const { data: adminUsers = [] } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get('/admin/users')).data.data,
    enabled: tab === 'users' && user?.role === 'admin',
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data.data,
  });

  const { data: hobbies = [] } = useQuery<Hobby[]>({
    queryKey: ['hobbies'],
    queryFn: async () => (await api.get('/hobbies')).data.data,
  });

  const { data: communities = [] } = useQuery<Community[]>({
    queryKey: ['communities'],
    queryFn: async () => (await api.get('/communities')).data.data,
  });

  const { data: reports = [] } = useQuery({
    queryKey: ['admin-reports'],
    queryFn: async () => (await api.get('/admin/reports?status=all')).data.data,
    enabled: tab === 'reports',
  });

  const suspendMutation = useMutation({
    mutationFn: async ({ id, is_suspended }: { id: number; is_suspended: boolean }) =>
      api.patch(`/admin/users/${id}/${is_suspended ? 'restore' : 'suspend'}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  const resolveReport = useMutation({
    mutationFn: async ({ id, remove }: { id: number; remove: boolean }) =>
      api.patch(`/admin/reports/${id}`, {
        action: 'resolve',
        remove_content: remove,
        resolution_note: 'Reviewed by moderator',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    },
  });

  const createCategory = useMutation({
    mutationFn: async () => api.post('/admin/categories', { name: newCat }),
    onSuccess: () => {
      setNewCat('');
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });

  const createHobby = useMutation({
    mutationFn: async () =>
      api.post('/admin/hobbies', { name: newHobby, category_id: Number(newHobbyCat) }),
    onSuccess: () => {
      setNewHobby('');
      queryClient.invalidateQueries({ queryKey: ['hobbies'] });
    },
  });

  const createCommunity = useMutation({
    mutationFn: async () =>
      api.post('/admin/communities', { name: newComm, hobby_id: Number(newCommHobby) }),
    onSuccess: () => {
      setNewComm('');
      queryClient.invalidateQueries({ queryKey: ['communities'] });
    },
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
            Administration
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
            Community Operations
          </h1>
        </div>

        <Tabs
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'users', label: 'Users' },
            { id: 'categories', label: 'Categories' },
            { id: 'hobbies', label: 'Hobbies' },
            { id: 'communities', label: 'Communities' },
            { id: 'reports', label: 'Reports' },
          ]}
          active={tab}
          onChange={(id) => navigate(id === 'overview' ? '/admin' : `/admin/${id}`)}
        />

        {tab === 'overview' && stats && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ['Total users', stats.total_users],
              ['Active users', stats.active_users],
              ['Communities', stats.total_communities],
              ['Posts', stats.total_posts],
              ['Pending reports', stats.pending_reports],
            ].map(([label, val]) => (
              <Card key={String(label)} className="p-5">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
                  {label}
                </p>
                <p className="mt-2 font-editorial text-3xl font-medium text-ink">{val}</p>
              </Card>
            ))}
          </div>
        )}

        {tab === 'users' && (
          <Card className="divide-y divide-edge">
            {adminUsers.map((u: any) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-bold text-ink">
                    {u.full_name} <span className="text-xs text-muted">@{u.username}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {u.email} · <Badge>{u.role}</Badge>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={u.is_suspended ? 'soft' : 'outline'}
                  onClick={() =>
                    suspendMutation.mutate({ id: u.id, is_suspended: u.is_suspended })
                  }
                >
                  {u.is_suspended ? 'Restore' : 'Suspend'}
                </Button>
              </div>
            ))}
          </Card>
        )}

        {tab === 'categories' && (
          <div className="space-y-4">
            <Card className="flex gap-2 p-4">
              <Input
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                placeholder="New category name…"
              />
              <Button variant="primary" onClick={() => createCategory.mutate()}>
                Add category
              </Button>
            </Card>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((c) => (
                <Card key={c.id} className="p-4">
                  <p className="font-bold text-ink">{c.name}</p>
                  <p className="text-xs text-muted">{c.hobby_count} hobbies</p>
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab === 'hobbies' && (
          <div className="space-y-4">
            <Card className="grid gap-2 p-4 sm:grid-cols-[1fr_200px_auto]">
              <Input
                value={newHobby}
                onChange={(e) => setNewHobby(e.target.value)}
                placeholder="New hobby name…"
              />
              <Select value={newHobbyCat} onChange={(e) => setNewHobbyCat(e.target.value)}>
                <option value="">Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Button variant="primary" onClick={() => createHobby.mutate()}>
                Add hobby
              </Button>
            </Card>
            <div className="grid gap-3 sm:grid-cols-3">
              {hobbies.map((h) => (
                <Card key={h.id} className="p-4">
                  <Badge>{h.category_name}</Badge>
                  <p className="mt-2 font-bold text-ink">{h.name}</p>
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab === 'communities' && (
          <div className="space-y-4">
            <Card className="grid gap-2 p-4 sm:grid-cols-[1fr_200px_auto]">
              <Input
                value={newComm}
                onChange={(e) => setNewComm(e.target.value)}
                placeholder="New community name…"
              />
              <Select value={newCommHobby} onChange={(e) => setNewCommHobby(e.target.value)}>
                <option value="">Hobby</option>
                {hobbies.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
              <Button variant="primary" onClick={() => createCommunity.mutate()}>
                Create community
              </Button>
            </Card>
            <div className="grid gap-3 sm:grid-cols-2">
              {communities.map((c) => (
                <Card key={c.id} className="p-4">
                  <p className="font-bold text-ink">{c.name}</p>
                  <p className="text-xs text-muted">
                    {c.hobby_name} · {c.member_count} members
                  </p>
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab === 'reports' && (
          <Card className="divide-y divide-edge">
            {reports.length === 0 ? (
              <p className="p-6 text-sm text-muted">No reports submitted.</p>
            ) : (
              reports.map((r: any) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge>{r.status}</Badge>
                      <span className="text-sm font-bold text-ink">
                        {r.target_type} #{r.target_id} — {r.reason}
                      </span>
                    </div>
                    {r.details && <p className="mt-1 text-xs text-muted">{r.details}</p>}
                  </div>
                  {r.status === 'pending' && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => resolveReport.mutate({ id: r.id, remove: false })}
                      >
                        Dismiss
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => resolveReport.mutate({ id: r.id, remove: true })}
                      >
                        Remove content
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </Card>
        )}
      </div>
    </AppShell>
  );
}
