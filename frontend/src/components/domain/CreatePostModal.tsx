import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Video, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { ProgressBar } from '../ui/ProgressBar';
import { api, getApiError, uploadMediaFile } from '../../services/api';
import type { Hobby, PostMedia } from '../../types';

export function CreatePostModal({
  open,
  onClose,
  defaultCommunityId,
  defaultHobbyId,
}: {
  open: boolean;
  onClose: () => void;
  defaultCommunityId?: number;
  defaultHobbyId?: number;
}) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');
  const [hobbyId, setHobbyId] = useState<string>(defaultHobbyId ? String(defaultHobbyId) : '');
  const [visibility, setVisibility] = useState('public');
  const [tags, setTags] = useState('');
  const [media, setMedia] = useState<Omit<PostMedia, 'id' | 'sort_order'>[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const { data: hobbies = [] } = useQuery<Hobby[]>({
    queryKey: ['hobbies'],
    queryFn: async () => (await api.get('/hobbies')).data.data,
    enabled: open,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      await api.post('/posts', {
        body,
        hobby_id: hobbyId ? Number(hobbyId) : null,
        community_id: defaultCommunityId ?? null,
        visibility,
        tags,
        media,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      setBody('');
      setTags('');
      setMedia([]);
      setErrorMsg('');
      onClose();
    },
    onError: (err) => setErrorMsg(getApiError(err)),
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
    <Modal open={open} onClose={onClose} title="Create a post">
      <div className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-moon bg-wash px-3.5 py-2.5 text-xs font-bold text-ink">
            {errorMsg}
          </div>
        )}

        <Textarea
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="What are you making, practicing, or learning today?"
        />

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
            <span>{uploading ? `Uploading ${uploadProgress}%…` : 'Choose images'}</span>
            <input type="file" accept="image/*" multiple className="hidden" onChange={handleFileUpload} />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-moon bg-wash px-3 py-2 text-xs font-bold text-ink hover:bg-decant/30">
            <Video className="size-4" />
            <span>Choose a video</span>
            <input type="file" accept="video/*" className="hidden" onChange={handleFileUpload} />
          </label>
        </div>

        {uploading && <ProgressBar value={uploadProgress} />}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Hobby</label>
            <Select value={hobbyId} onChange={(e) => setHobbyId(e.target.value)}>
              <option value="">Select a hobby</option>
              {hobbies.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Visibility</label>
            <Select value={visibility} onChange={(e) => setVisibility(e.target.value)}>
              <option value="public">Public</option>
              <option value="community">Community members</option>
              <option value="followers">Followers only</option>
              <option value="private">Private</option>
            </Select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-muted">Tags (optional)</label>
          <Input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="watercolor, sketchbook, practice"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <Link
            to="/create-post"
            onClick={onClose}
            className="text-xs font-bold text-muted hover:text-ink hover:underline"
          >
            Open full composer
          </Link>
          <Button
            variant="primary"
            disabled={!body.trim() || createMutation.isPending || uploading}
            onClick={() => createMutation.mutate()}
          >
            {createMutation.isPending ? 'Publishing…' : 'Publish post'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
