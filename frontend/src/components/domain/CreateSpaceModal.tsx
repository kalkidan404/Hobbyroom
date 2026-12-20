import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { api, getApiError, uploadMediaFile } from '../../services/api';

const SUGGESTIONS = [
  'Watercolour Painting',
  'Analog Photography',
  'Learning French',
  'Guitar',
  'Baking',
];

export function CreateSpaceModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [visibility, setVisibility] = useState<'private' | 'public' | 'followers'>('private');
  const [errorMsg, setErrorMsg] = useState('');

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post('/spaces', {
        name,
        description,
        cover_url: coverUrl,
        visibility,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-spaces'] });
      queryClient.invalidateQueries({ queryKey: ['public-spaces'] });
      queryClient.invalidateQueries({ queryKey: ['my-activity'] });
      setName('');
      setDescription('');
      setCoverUrl(null);
      setErrorMsg('');
      onClose();
    },
    onError: (err) => setErrorMsg(getApiError(err)),
  });

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadMediaFile(file, 'hobby-spaces');
      setCoverUrl(uploaded.url);
    } catch (err) {
      setErrorMsg(getApiError(err, 'Cover upload failed.'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create a Hobby Space">
      <div className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-moon bg-wash px-3.5 py-2.5 text-xs font-bold text-ink">
            {errorMsg}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-bold text-muted">
            Hobby name (any custom hobby)
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Watercolour Painting, Building Keyboards"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setName(s)}
                className="cursor-pointer rounded-full border border-edge bg-wash px-2.5 py-1 text-[11px] font-bold text-muted hover:text-ink"
              >
                + {s}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-muted">
            Description (optional)
          </label>
          <Textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this space for?"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-muted">
            Cover image (optional)
          </label>
          {coverUrl ? (
            <div className="relative h-28 overflow-hidden rounded-xl border border-edge">
              <img src={coverUrl} alt="Cover preview" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setCoverUrl(null)}
                className="absolute right-2 top-2 flex size-6 cursor-pointer items-center justify-center rounded-full bg-night text-blossom"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-edge bg-wash px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-elevated">
              <ImagePlus className="size-4" />
              <span>{uploading ? 'Uploading…' : 'Upload cover image'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
            </label>
          )}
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
            <option value="public">Public (discoverable)</option>
          </Select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim() || uploading || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            {createMutation.isPending ? 'Creating…' : 'Create Hobby Space'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
