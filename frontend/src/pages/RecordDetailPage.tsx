import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Calendar,
  ExternalLink,
  FolderKanban,
  Globe,
  Heart,
  Lock,
  Pencil,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCalendarDate, formatRelativeTime } from '../utils/date';
import type { HobbyRecord, Project } from '../types';

interface RecordCommentItem {
  id: number;
  body: string;
  created_at: string;
  author: { id: number; username: string; full_name: string; avatar_url: string | null };
  replies: RecordCommentItem[];
}

export function RecordDetailPage() {
  const { recordId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [commentBody, setCommentBody] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  // Edit state
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editType, setEditType] = useState('');
  const [editProjectId, setEditProjectId] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editExternalLink, setEditExternalLink] = useState('');
  const [editVisibility, setEditVisibility] = useState<'private' | 'public' | 'followers'>('private');
  const [editError, setEditError] = useState('');

  const { data: record, isLoading, isError } = useQuery<HobbyRecord>({
    queryKey: ['record', recordId],
    queryFn: async () => (await api.get(`/records/${recordId}`)).data.data,
  });

  useEffect(() => {
    if (!record) return;
    setEditTitle(record.title || '');
    setEditNotes(record.notes || '');
    setEditDate(record.activity_date || '');
    setEditType(record.record_type || '');
    setEditProjectId(record.project_id ? String(record.project_id) : '');
    setEditTags((record.tags || []).join(', '));
    setEditExternalLink(record.external_link || '');
    setEditVisibility(record.visibility);
  }, [record]);

  const { data: spaceProjects = [] } = useQuery<Project[]>({
    queryKey: ['projects', String(record?.hobby_space_id)],
    queryFn: async () => (await api.get(`/projects?space_id=${record!.hobby_space_id}`)).data.data,
    enabled: Boolean(record && editOpen),
  });

  const { data: comments = [] } = useQuery<RecordCommentItem[]>({
    queryKey: ['record-comments', recordId],
    queryFn: async () => (await api.get(`/records/${recordId}/comments`)).data.data,
    enabled: Boolean(record && (record.visibility === 'public' || record.visibility === 'followers')),
  });

  const updateRecord = useMutation({
    mutationFn: async () =>
      api.put(`/records/${recordId}`, {
        title: editTitle,
        notes: editNotes,
        activity_date: editDate || undefined,
        record_type: editType || null,
        project_id: editProjectId ? Number(editProjectId) : null,
        tags: editTags,
        external_link: editExternalLink || null,
        visibility: editVisibility,
      }),
    onSuccess: () => {
      setEditError('');
      setEditOpen(false);
      queryClient.invalidateQueries({ queryKey: ['record', recordId] });
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['space-activity'] });
      queryClient.invalidateQueries({ queryKey: ['my-activity'] });
      queryClient.invalidateQueries({ queryKey: ['profile-activity'] });
    },
    onError: (err) => setEditError(getApiError(err)),
  });

  const deleteRecord = useMutation({
    mutationFn: async () => api.delete(`/records/${recordId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['my-spaces'] });
      queryClient.invalidateQueries({ queryKey: ['space-activity'] });
      navigate(record ? `/my-hobbies/${record.hobby_space_id}` : '/you');
    },
  });

  const likeMutation = useMutation({
    mutationFn: async () => {
      if (record?.liked_by_me) {
        await api.delete(`/records/${recordId}/like`);
      } else {
        await api.post(`/records/${recordId}/like`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['record', recordId] });
      queryClient.invalidateQueries({ queryKey: ['records'] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (record?.saved_by_me) {
        await api.delete(`/saved/records/${recordId}`);
      } else {
        await api.post(`/saved/records/${recordId}`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['record', recordId] });
      queryClient.invalidateQueries({ queryKey: ['saved'] });
    },
  });

  const commentMutation = useMutation({
    mutationFn: async () =>
      api.post(`/records/${recordId}/comments`, { body: commentBody }),
    onSuccess: () => {
      setCommentBody('');
      queryClient.invalidateQueries({ queryKey: ['record-comments', recordId] });
      queryClient.invalidateQueries({ queryKey: ['record', recordId] });
    },
  });

  if (isLoading) {
    return (
      <AppShell>
        <p className="py-12 text-center text-sm text-muted">Loading entry…</p>
      </AppShell>
    );
  }

  if (isError || !record) {
    return (
      <AppShell>
        <div className="border-t border-edge py-12 text-center text-sm text-muted">
          This record is private or unavailable.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <article className="mx-auto max-w-3xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`/my-hobbies/${record.hobby_space_id}`}
            className="text-xs font-bold text-muted hover:text-ink"
          >
            ← Back to {record.hobby_space_name || 'Hobby Space'}
          </Link>

          {record.is_owner && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil className="size-3.5" /> Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => deleteRecord.mutate()}
                disabled={deleteRecord.isPending}
              >
                <Trash2 className="size-3.5" /> Delete
              </Button>
            </div>
          )}
        </div>

        <header className="space-y-4 border-b border-edge pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>
              {record.visibility === 'private' ? (
                <>
                  <Lock className="size-3" /> Private
                </>
              ) : (
                <>
                  <Globe className="size-3" /> {record.visibility}
                </>
              )}
            </Badge>
            {record.record_type && <Badge>{record.record_type}</Badge>}
            {record.project_title && (
              <Link to={`/projects/${record.project_id}`}>
                <Badge>
                  <FolderKanban className="size-3" /> {record.project_title}
                </Badge>
              </Link>
            )}
          </div>

          <h1 className="font-editorial text-3xl font-medium tracking-[-0.03em] text-ink sm:text-5xl">
            {record.title || 'Journal Entry'}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
            {record.author && (
              <Link
                to={`/profile/${record.author.username}`}
                className="inline-flex items-center gap-2 font-semibold text-ink hover:text-accent"
              >
                <Avatar src={record.author.avatar_url} name={record.author.full_name} size="sm" />
                <span>{record.author.full_name}</span>
              </Link>
            )}
            {record.activity_date && (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Calendar className="size-3.5" />
                {formatCalendarDate(record.activity_date)}
              </span>
            )}
          </div>
        </header>

        {/* Media */}
        {record.media.length > 0 && (
          <div className={`grid gap-3 ${record.media.length === 1 ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
            {record.media.map((m) =>
              m.media_type === 'video' ? (
                <video
                  key={m.id}
                  src={m.url}
                  controls
                  className="max-h-[540px] w-full rounded-xl bg-wash object-cover"
                />
              ) : (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLightboxUrl(m.url)}
                  className="block w-full cursor-zoom-in overflow-hidden rounded-xl bg-wash"
                >
                  <img
                    src={m.url}
                    alt={record.title || 'Record attachment'}
                    className="max-h-[540px] w-full object-cover"
                  />
                </button>
              ),
            )}
          </div>
        )}

        {/* Notes */}
        {record.notes && (
          <div className="whitespace-pre-line text-[16px] leading-[1.75] text-ink">
            {record.notes}
          </div>
        )}

        {record.external_link && (
          <div>
            <a
              href={record.external_link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
            >
              <ExternalLink className="size-4" /> {record.external_link}
            </a>
          </div>
        )}

        {record.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {record.tags.map((t) => (
              <Link
                key={t}
                to={`/search?q=${encodeURIComponent(t)}`}
                className="rounded-full border border-edge bg-paper px-3 py-1 text-xs font-medium text-muted hover:text-ink"
              >
                #{t}
              </Link>
            ))}
          </div>
        )}

        {/* Interactions & Comments */}
        {record.visibility !== 'private' && (
          <section className="space-y-6 border-t border-edge pt-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4 text-sm font-medium text-muted">
                <button
                  type="button"
                  disabled={!user || likeMutation.isPending}
                  onClick={() => likeMutation.mutate()}
                  className={`inline-flex cursor-pointer items-center gap-1.5 hover:text-ink disabled:cursor-default ${
                    record.liked_by_me ? 'font-bold text-accent' : ''
                  }`}
                >
                  <Heart className={`size-4 ${record.liked_by_me ? 'fill-current' : ''}`} />
                  <span>{record.like_count}</span>
                </button>
              </div>
              {user && (
                <button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  className={`inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold hover:text-ink ${
                    record.saved_by_me ? 'text-accent' : 'text-muted'
                  }`}
                >
                  <Bookmark className={`size-4 ${record.saved_by_me ? 'fill-current' : ''}`} />
                  {record.saved_by_me ? 'Saved' : 'Save'}
                </button>
              )}
            </div>

            <div className="space-y-4">
              <h2 className="font-editorial text-2xl font-medium text-ink">Comments</h2>
              {user ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (commentBody.trim()) commentMutation.mutate();
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Write a comment…"
                  />
                  <Button type="submit" variant="primary" disabled={!commentBody.trim()}>
                    Comment
                  </Button>
                </form>
              ) : (
                <p className="text-xs text-muted">
                  <Link to="/login" className="font-semibold text-ink underline">
                    Sign in
                  </Link>{' '}
                  to leave a comment.
                </p>
              )}

              <div className="divide-y divide-edge">
                {comments.length === 0 ? (
                  <p className="py-4 text-sm text-muted">No comments yet.</p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex items-start gap-3 py-4">
                      <Avatar src={c.author.avatar_url} name={c.author.full_name} size="sm" />
                      <div>
                        <span className="text-sm font-bold text-ink">{c.author.full_name}</span>{' '}
                        <span className="text-xs text-muted">{formatRelativeTime(c.created_at)}</span>
                        <p className="mt-1 text-sm text-ink">{c.body}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        )}
      </article>

      {/* Lightbox */}
      <Modal open={Boolean(lightboxUrl)} onClose={() => setLightboxUrl(null)} maxWidth="max-w-3xl">
        {lightboxUrl && (
          <img
            src={lightboxUrl}
            alt="Full view"
            className="max-h-[82dvh] w-full rounded-xl object-contain"
          />
        )}
      </Modal>

      {/* Edit Record Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit record">
        <div className="space-y-4">
          {editError && (
            <div className="rounded-xl border border-moon bg-wash px-3.5 py-2 text-xs font-bold text-ink">
              {editError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Title</label>
            <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Notes</label>
            <Textarea rows={4} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Activity date</label>
              <Input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Type</label>
              <Select value={editType} onChange={(e) => setEditType(e.target.value)}>
                <option value="">Any</option>
                <option value="practice">Practice</option>
                <option value="creation">Creation</option>
                <option value="experiment">Experiment</option>
                <option value="reflection">Reflection</option>
                <option value="discovery">Discovery</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Privacy</label>
              <Select
                value={editVisibility}
                onChange={(e) =>
                  setEditVisibility(e.target.value as 'private' | 'public' | 'followers')
                }
              >
                <option value="private">Private</option>
                <option value="followers">Followers only</option>
                <option value="public">Public</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Project (optional)</label>
              <Select value={editProjectId} onChange={(e) => setEditProjectId(e.target.value)}>
                <option value="">None</option>
                {spaceProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Tags</label>
              <Input value={editTags} onChange={(e) => setEditTags(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-muted">External link</label>
            <Input
              value={editExternalLink}
              onChange={(e) => setEditExternalLink(e.target.value)}
              placeholder="https://…"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={updateRecord.isPending}
              onClick={() => updateRecord.mutate()}
            >
              {updateRecord.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
