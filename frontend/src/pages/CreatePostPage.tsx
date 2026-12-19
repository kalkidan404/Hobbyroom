import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ImagePlus, Video, X } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Select, Textarea } from '../components/ui/Input';
import { api, getApiError } from '../services/api';
import type { Hobby, PostMedia } from '../types';

export function CreatePostPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [postType, setPostType] = useState('post');
  const [hobbyId, setHobbyId] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [tags, setTags] = useState('');
  const [media, setMedia] = useState<Omit<PostMedia, 'id' | 'sort_order'>[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const { data: hobbies = [] } = useQuery<Hobby[]>({
    queryKey: ['hobbies'],
    queryFn: async () => (await api.get('/hobbies')).data.data,
  });

  const publishMutation = useMutation({
    mutationFn: async () =>
      api.post('/posts', {
        title: title || null,
        body,
        post_type: postType,
        hobby_id: hobbyId ? Number(hobbyId) : null,
        visibility,
        tags,
        media,
      }),
    onSuccess: (res) => navigate(`/posts/${res.data.data.id}`),
    onError: (err) => setErrorMsg(getApiError(err)),
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await api.post('/media/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMedia((prev) => [...prev, res.data.data]);
    } catch (err) {
      setErrorMsg(getApiError(err));
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
            Share with your circle
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
            Create a post
          </h1>
        </div>

        <Card className="space-y-4 p-6">
          {errorMsg && (
            <div className="rounded-xl border border-moon bg-wash px-3.5 py-2.5 text-xs font-bold text-ink">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-muted">
              Title (optional, great for discussions)
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your post or question a title…"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Body</label>
            <Textarea
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share what you're making, practicing, or asking…"
            />
          </div>

          {media.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {media.map((m, idx) => (
                <div key={idx} className="relative h-24 w-28 overflow-hidden rounded-xl border border-edge">
                  <img src={m.url} alt="" className="h-full w-full object-cover" />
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
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-moon bg-wash px-3 py-2 text-xs font-bold text-ink">
              <ImagePlus className="size-4" /> Choose images
              <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
            </label>
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-moon bg-wash px-3 py-2 text-xs font-bold text-ink">
              <Video className="size-4" /> Choose a video
              <input type="file" accept="video/*" className="hidden" onChange={handleUpload} />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Post type</label>
              <Select value={postType} onChange={(e) => setPostType(e.target.value)}>
                <option value="post">Post</option>
                <option value="progress">Progress update</option>
                <option value="discussion">Discussion</option>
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
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Visibility</label>
              <Select value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                <option value="public">Public</option>
                <option value="community">Community</option>
                <option value="followers">Followers</option>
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

          <div className="flex justify-end">
            <Button
              variant="primary"
              disabled={!body.trim() || publishMutation.isPending}
              onClick={() => publishMutation.mutate()}
            >
              {publishMutation.isPending ? 'Publishing…' : 'Publish post'}
            </Button>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
