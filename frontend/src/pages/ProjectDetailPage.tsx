import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { RecordCard } from '../components/domain/RecordCard';
import { CreateRecordModal } from '../components/domain/CreateRecordModal';
import { api, getApiError } from '../services/api';
import type { Project } from '../types';

export function ProjectDetailPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'completed' | 'paused'>('active');
  const [editVisibility, setEditVisibility] = useState<'private' | 'public' | 'followers'>('private');
  const [editError, setEditError] = useState('');

  const { data: project, isLoading, isError } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: async () => (await api.get(`/projects/${projectId}`)).data.data,
  });

  useEffect(() => {
    if (!project) return;
    setEditTitle(project.title);
    setEditDesc(project.description || '');
    setEditStatus(project.status);
    setEditVisibility(project.visibility);
  }, [project]);

  const updateProject = useMutation({
    mutationFn: async () =>
      api.put(`/projects/${projectId}`, {
        title: editTitle,
        description: editDesc,
        status: editStatus,
        visibility: editVisibility,
      }),
    onSuccess: () => {
      setEditError('');
      setEditOpen(false);
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['space-activity'] });
      queryClient.invalidateQueries({ queryKey: ['my-activity'] });
    },
    onError: (err) => setEditError(getApiError(err)),
  });

  const deleteProject = useMutation({
    mutationFn: async () => api.delete(`/projects/${projectId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['space-activity'] });
      navigate(project ? `/my-hobbies/${project.hobby_space_id}` : '/you');
    },
  });

  if (isLoading) {
    return (
      <AppShell>
        <p className="py-12 text-center text-sm text-muted">Loading project…</p>
      </AppShell>
    );
  }

  if (isError || !project) {
    return (
      <AppShell>
        <div className="border-t border-edge py-12 text-center text-sm text-muted">
          This project is private or unavailable.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-8">
        <Link
          to={`/my-hobbies/${project.hobby_space_id}`}
          className="inline-block text-xs font-bold text-muted hover:text-ink"
        >
          ← Back to {project.hobby_space_name || 'Hobby Space'}
        </Link>

        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-edge pb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{project.status}</Badge>
              <Badge>
                {project.visibility === 'private' ? (
                  <>
                    <Lock className="size-3" /> Private
                  </>
                ) : (
                  <>
                    <Globe className="size-3" /> {project.visibility}
                  </>
                )}
              </Badge>
            </div>
            <h1 className="mt-2 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
              {project.title}
            </h1>
            {project.description && (
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
                {project.description}
              </p>
            )}
          </div>

          {project.is_owner && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil className="size-3.5" /> Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => deleteProject.mutate()}
                disabled={deleteProject.isPending}
              >
                <Trash2 className="size-3.5" /> Delete
              </Button>
              <Button variant="primary" size="sm" onClick={() => setRecordModalOpen(true)}>
                <Plus className="size-4" /> Add record
              </Button>
            </div>
          )}
        </header>

        <section className="space-y-4">
          <h2 className="font-editorial text-2xl font-medium text-ink">
            Project Records ({project.records?.length || 0})
          </h2>
          {(project.records || []).length === 0 ? (
            <p className="py-6 text-sm text-muted">No records in this project yet.</p>
          ) : (
            <div className="space-y-4">
              {project.records?.map((r) => (
                <RecordCard key={r.id} record={r} showAuthor={false} />
              ))}
            </div>
          )}
        </section>
      </div>

      <CreateRecordModal
        open={recordModalOpen}
        onClose={() => setRecordModalOpen(false)}
        defaultSpaceId={project.hobby_space_id}
        defaultProjectId={project.id}
      />

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit project">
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
            <label className="mb-1 block text-xs font-bold text-muted">Description</label>
            <Textarea rows={3} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Status</label>
              <Select
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as 'active' | 'completed' | 'paused')
                }
              >
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="paused">Paused</option>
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
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!editTitle.trim() || updateProject.isPending}
              onClick={() => updateProject.mutate()}
            >
              {updateProject.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
