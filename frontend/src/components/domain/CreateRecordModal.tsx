import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Globe, ImagePlus, Lock, Users, Video, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { ProgressBar } from '../ui/ProgressBar';
import { api, getApiError, uploadMediaFile } from '../../services/api';
import type { HobbySpace, PostMedia, Project } from '../../types';

const DRAFT_STORAGE_KEY = 'hobbyroom_record_draft';

export function CreateRecordModal({
  open,
  onClose,
  defaultSpaceId,
  defaultProjectId,
}: {
  open: boolean;
  onClose: () => void;
  defaultSpaceId?: number;
  defaultProjectId?: number;
}) {
  const queryClient = useQueryClient();
  const [spaceId, setSpaceId] = useState<string>(defaultSpaceId ? String(defaultSpaceId) : '');
  const [projectId, setProjectId] = useState<string>(
    defaultProjectId ? String(defaultProjectId) : '',
  );
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [activityDate, setActivityDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [recordType, setRecordType] = useState('');
  const [externalLink, setExternalLink] = useState('');
  const [tags, setTags] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'public' | 'followers'>('private');
  const [media, setMedia] = useState<Omit<PostMedia, 'id' | 'sort_order'>[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [draftNotice, setDraftNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: spaces = [] } = useQuery<HobbySpace[]>({
    queryKey: ['my-spaces'],
    queryFn: async () => (await api.get('/spaces')).data.data,
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (!title && !notes && media.length === 0) {
          if (draft.title) setTitle(draft.title);
          if (draft.notes) setNotes(draft.notes);
          if (draft.spaceId && !defaultSpaceId) setSpaceId(String(draft.spaceId));
          if (draft.visibility) setVisibility(draft.visibility);
          if (Array.isArray(draft.media)) setMedia(draft.media);
        }
      }
    } catch {
      // ignore invalid draft JSON
    }
  }, [open, defaultSpaceId]);

  useEffect(() => {
    if (defaultSpaceId) {
      setSpaceId(String(defaultSpaceId));
    } else if (!spaceId && spaces.length > 0) {
      setSpaceId(String(spaces[0].id));
    }
  }, [defaultSpaceId, spaces, spaceId]);

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['projects', spaceId],
    queryFn: async () => (await api.get(`/projects?space_id=${spaceId}`)).data.data,
    enabled: open && Boolean(spaceId),
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post('/records', {
        hobby_space_id: Number(spaceId),
        project_id: projectId ? Number(projectId) : null,
        title,
        notes,
        activity_date: activityDate,
        record_type: recordType || null,
        external_link: externalLink || null,
        tags,
        visibility,
        media,
      }),
    onSuccess: () => {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['my-spaces'] });
      queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
      queryClient.invalidateQueries({ queryKey: ['space-activity'] });
      queryClient.invalidateQueries({ queryKey: ['my-activity'] });
      queryClient.invalidateQueries({ queryKey: ['profile-activity'] });
      if (projectId) queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      setTitle('');
      setNotes('');
      setExternalLink('');
      setTags('');
      setMedia([]);
      setDraftNotice('');
      setErrorMsg('');
      onClose();
    },
    onError: (err) => setErrorMsg(getApiError(err)),
  });

  const handleSaveDraft = () => {
    localStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({ spaceId, title, notes, visibility, media }),
    );
    setDraftNotice('Draft saved locally.');
    setTimeout(() => {
      setDraftNotice('');
      onClose();
    }, 700);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    setUploadProgress(0);
    setErrorMsg('');
    try {
      for (const file of files) {
        const uploaded = await uploadMediaFile(file, 'records', setUploadProgress);
        setMedia((prev) => [...prev, uploaded]);
      }
    } catch (err) {
      setErrorMsg(getApiError(err, 'Upload failed.'));
    } finally {
      setUploading(false);
      setUploadProgress(0);
      e.target.value = '';
    }
  };

  const canSubmit = Boolean(spaceId && (title.trim() || notes.trim() || media.length > 0));

  return (
    <Modal open={open} onClose={onClose} title="What have you been doing today?" maxWidth="max-w-xl">
      <div className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-moon bg-wash px-3.5 py-2.5 text-xs font-bold text-ink">
            {errorMsg}
          </div>
        )}
        {draftNotice && (
          <div className="rounded-xl border border-edge bg-wash px-3.5 py-2 text-xs font-bold text-ink">
            {draftNotice}
          </div>
        )}

        <div>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (optional) — e.g., Wet-on-wet eucalyptus study"
            className="font-editorial text-lg"
          />
        </div>

        <div>
          <Textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Write a quick note, reflection, or what you tried today…"
          />
        </div>

        {media.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {media.map((m, idx) => (
              <div key={idx} className="relative h-20 w-24 overflow-hidden rounded-xl border border-edge">
                {m.media_type === 'image' ? (
                  <img src={m.url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center bg-wash text-xs font-bold">
                    Video
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setMedia((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute right-1 top-1 flex size-5 cursor-pointer items-center justify-center rounded-full bg-night text-blossom"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-edge bg-wash px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-elevated">
            <ImagePlus className="size-4" />
            <span>{uploading ? `Uploading ${uploadProgress}%…` : 'Add photos'}</span>
            <input type="file" accept="image/*" multiple className="hidden" onChange={handleUpload} />
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-edge bg-wash px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-elevated">
            <Video className="size-4" />
            <span>Add video</span>
            <input type="file" accept="video/*" className="hidden" onChange={handleUpload} />
          </label>
        </div>

        {uploading && <ProgressBar value={uploadProgress} />}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Hobby Space</label>
            <Select value={spaceId} onChange={(e) => setSpaceId(e.target.value)}>
              <option value="">Select a Hobby Space</option>
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          {projects.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                Project (optional)
              </label>
              <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">None (standalone entry)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        {/* Clear Visibility Choice */}
        <div className="rounded-xl border border-edge bg-wash/50 p-3">
          <p className="mb-2 text-xs font-bold text-muted">Who can see this?</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                { id: 'private', label: 'Private', sub: 'Only you', Icon: Lock },
                { id: 'followers', label: 'Followers', sub: 'People following you', Icon: Users },
                { id: 'public', label: 'Public', sub: 'Discover & profile', Icon: Globe },
              ] as const
            ).map(({ id, label, sub, Icon }) => {
              const active = visibility === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setVisibility(id)}
                  className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-ink bg-paper text-ink'
                      : 'border-transparent text-muted hover:bg-paper/60 hover:text-ink'
                  }`}
                >
                  <Icon className="mt-0.5 size-3.5 shrink-0" />
                  <div>
                    <p className="text-xs font-bold">{label}</p>
                    <p className="text-[11px] opacity-80">{sub}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Details Toggle */}
        <div>
          <button
            type="button"
            onClick={() => setShowMoreOptions((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-muted hover:text-ink"
          >
            <ChevronDown
              className={`size-3.5 transition-transform ${showMoreOptions ? 'rotate-180' : ''}`}
            />
            {showMoreOptions ? 'Hide optional details' : 'Date, tags, or link (optional)'}
          </button>

          {showMoreOptions && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">Activity date</label>
                <Input
                  type="date"
                  value={activityDate}
                  onChange={(e) => setActivityDate(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">Type</label>
                <Select value={recordType} onChange={(e) => setRecordType(e.target.value)}>
                  <option value="">Any</option>
                  <option value="practice">Practice</option>
                  <option value="creation">Creation</option>
                  <option value="experiment">Experiment</option>
                  <option value="reflection">Reflection</option>
                  <option value="discovery">Discovery</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">Tags</label>
                <Input
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="sketchbook, pigment"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">External link</label>
                <Input
                  value={externalLink}
                  onChange={(e) => setExternalLink(e.target.value)}
                  placeholder="https://…"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge pt-3">
          <Button
            variant="outline"
            size="sm"
            disabled={!title.trim() && !notes.trim() && media.length === 0}
            onClick={handleSaveDraft}
          >
            Save draft
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!canSubmit || uploading || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending
                ? 'Saving…'
                : visibility === 'private'
                  ? 'Save privately'
                  : visibility === 'followers'
                    ? 'Share with followers'
                    : 'Publish entry'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
