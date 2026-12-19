import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, ExternalLink, Library, Plus } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { Hobby, ResourceItem } from '../types';

export function ResourcesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [typeTab, setTypeTab] = useState('all');
  const [q, setQ] = useState('');
  const [hobby, setHobby] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [resourceType, setResourceType] = useState('article');
  const [hobbyId, setHobbyId] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: hobbies = [] } = useQuery<Hobby[]>({
    queryKey: ['hobbies'],
    queryFn: async () => (await api.get('/hobbies')).data.data,
  });

  const { data: resources = [], isLoading } = useQuery<ResourceItem[]>({
    queryKey: ['resources', typeTab, q, hobby],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (typeTab !== 'all') params.set('type', typeTab);
      if (q) params.set('q', q);
      if (hobby) params.set('hobby', hobby);
      return (await api.get(`/resources?${params.toString()}`)).data.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post('/resources', {
        title,
        description,
        resource_type: resourceType,
        hobby_id: Number(hobbyId),
        external_url: externalUrl,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      setTitle('');
      setDescription('');
      setExternalUrl('');
      setErrorMsg('');
      setModalOpen(false);
    },
    onError: (err) => setErrorMsg(getApiError(err)),
  });

  const saveMutation = useMutation({
    mutationFn: async (r: ResourceItem) => {
      if (r.saved_by_me) {
        await api.delete(`/saved/resources/${r.id}`);
      } else {
        await api.post(`/saved/resources/${r.id}`);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['resources'] }),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
              Shared knowledge
            </p>
            <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
              Resource Library
            </h1>
          </div>
          {user && (
            <Button variant="primary" onClick={() => setModalOpen(true)}>
              <Plus className="size-4" /> Share resource
            </Button>
          )}
        </div>

        <Tabs
          tabs={[
            { id: 'all', label: 'All types' },
            { id: 'tutorial', label: 'Tutorial' },
            { id: 'article', label: 'Article' },
            { id: 'guide', label: 'Learning guide' },
            { id: 'video', label: 'Video' },
          ]}
          active={typeTab}
          onChange={setTypeTab}
        />

        <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search guides, tutorials, books…"
          />
          <Select value={hobby} onChange={(e) => setHobby(e.target.value)}>
            <option value="">All hobbies</option>
            {hobbies.map((h) => (
              <option key={h.id} value={h.slug}>
                {h.name}
              </option>
            ))}
          </Select>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted">Loading resources…</p>
        ) : resources.length === 0 ? (
          <EmptyState
            icon={<Library className="size-6" />}
            title="No resources found"
            description="Share a helpful tutorial, article, or book for fellow learners."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {resources.map((r) => (
              <Card key={r.id} className="flex flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex gap-2">
                    <Badge>{r.resource_type}</Badge>
                    {r.hobby_name && <Badge>{r.hobby_name}</Badge>}
                  </div>
                  {user && (
                    <button
                      type="button"
                      onClick={() => saveMutation.mutate(r)}
                      className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-wash hover:text-ink"
                    >
                      <Bookmark className={`size-4 ${r.saved_by_me ? 'fill-current text-ink' : ''}`} />
                    </button>
                  )}
                </div>
                <h3 className="mt-2.5 font-editorial text-2xl font-medium text-ink">{r.title}</h3>
                <p className="mt-1.5 flex-1 text-sm text-muted">{r.description}</p>
                <div className="mt-4 flex items-center justify-between pt-2 text-xs">
                  <span className="text-muted">Shared by {r.author.full_name}</span>
                  <a
                    href={r.external_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-ink hover:underline"
                  >
                    Open <ExternalLink className="size-3.5" />
                  </a>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Share a learning resource">
        <div className="space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-moon bg-wash px-3.5 py-2.5 text-xs font-bold text-ink">
              {errorMsg}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Title</label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">External URL</label>
            <Input
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Type</label>
              <Select value={resourceType} onChange={(e) => setResourceType(e.target.value)}>
                <option value="article">Article</option>
                <option value="tutorial">Tutorial</option>
                <option value="guide">Learning guide</option>
                <option value="book">Book</option>
                <option value="video">Video</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Hobby</label>
              <Select value={hobbyId} onChange={(e) => setHobbyId(e.target.value)}>
                <option value="">Select hobby</option>
                {hobbies.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Description</label>
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!title.trim() || !hobbyId || !externalUrl.trim()}
              onClick={() => createMutation.mutate()}
            >
              Share resource
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
