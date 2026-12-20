import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Video, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { ProgressBar } from '../ui/ProgressBar';
import { api, getApiError, uploadMediaFile } from '../../services/api';
import type { HobbySpace, PostMedia, Project } from '../../types';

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
  const [errorMsg, setErrorMsg] = useState('');

  const { data: spaces = [] } = useQuery<HobbySpace[]>({
    queryKey: ['my-spaces'],
    queryFn: async () => (await api.get('/spaces')).data.data,
    enabled: open,
  });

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
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['my-spaces'] });
      queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
      queryClient.invalidateQueries({ queryKey: ['space-activity'] });
      queryClient.invalidateQueries({ queryKey: ['my-activity'] });
      if (projectId) queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      setTitle('');
      setNotes('');
      setExternalLink('');
      setTags('');
      setMedia([]);
      setErrorMsg('');
      onClose();
    },
    onError: (err) => setErrorMsg(getApiError(err)),
  });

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

  return (
    <Modal open={open} onClose={onClose} title="Add a Hobby Record">
      <div className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-moon bg-wash px-3.5 py-2.5 text-xs font-bold text-ink">
            {errorMsg}
          </div>
        )}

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
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">
              Project (optional)
            </label>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">None (standalone record)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-muted">Title (optional)</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Wet-on-wet eucalyptus study"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-muted">
            Notes, observations, or what you learned
          </label>
          <Textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Write freely — settings, techniques, mistakes, or wins…"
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

        <div className="grid grid-cols-2 gap-3">
          <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-moon bg-wash px-3 py-2 text-xs font-bold text-ink hover:bg-decant/30">
            <ImagePlus className="size-4" />
            <span>{uploading ? `Uploading ${uploadProgress}%…` : 'Attach photos'}</span>
            <input type="file" accept="image/*" multiple className="hidden" onChange={handleUpload} />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-moon bg-wash px-3 py-2 text-xs font-bold text-ink hover:bg-decant/30">
            <Video className="size-4" />
            <span>Attach video</span>
            <input type="file" accept="video/*" className="hidden" onChange={handleUpload} />
          </label>
        </div>

        {uploading && <ProgressBar value={uploadProgress} />}

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Date</label>
            <Input
              type="date"
              value={activityDate}
              onChange={(e) => setActivityDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Type (optional)</label>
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
            <label className="mb-1 block text-xs font-bold text-muted">Privacy</label>
            <Select
              value={visibility}
              onChange={(e) =>
                setVisibility(e.target.value as 'private' | 'public' | 'followers')
              }
            >
              <option value="private">Private (only you)</option>
              <option value="followers">Followers only</option>
              <option value="public">Public</option>
            </Select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Custom tags</label>
            <Input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="sketchbook, pigment"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">
              Link or resource (optional)
            </label>
            <Input
              value={externalLink}
              onChange={(e) => setExternalLink(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!spaceId || (!title.trim() && !notes.trim() && media.length === 0) || createMutation.isPending || uploading}
            onClick={() => createMutation.mutate()}
          >
            {createMutation.isPending ? 'Saving…' : 'Save record'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
