import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Input';
import { api, getApiError } from '../../services/api';

const SUGGESTIONS = [
  'Watercolour Painting',
  'Analog Photography',
  'Learning French',
  'Guitar',
  'Baking',
  'Building Mechanical Keyboards',
  'Gardening',
  'Pottery',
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
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [tags, setTags] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'public' | 'followers'>('private');
  const [errorMsg, setErrorMsg] = useState('');

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post('/spaces', {
        name,
        description,
        started_at: startedAt,
        tags,
        visibility,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-spaces'] });
      queryClient.invalidateQueries({ queryKey: ['public-spaces'] });
      queryClient.invalidateQueries({ queryKey: ['my-activity'] });
      setName('');
      setDescription('');
      setTags('');
      setErrorMsg('');
      onClose();
    },
    onError: (err) => setErrorMsg(getApiError(err)),
  });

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
            placeholder="e.g., Watercolour Painting, Building Mechanical Keyboards"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUGGESTIONS.slice(0, 5).map((s) => (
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
          <label className="mb-1 block text-xs font-bold text-muted">Description</label>
          <Textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this space for?"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Start date</label>
            <Input
              type="date"
              value={startedAt}
              onChange={(e) => setStartedAt(e.target.value)}
            />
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
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-muted">Tags (optional)</label>
          <Input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="sketchbook, botanical, daily-practice"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim() || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            {createMutation.isPending ? 'Creating…' : 'Create Hobby Space'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
