import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Share2,
  Trash2,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { ReportModal } from './ReportModal';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatRelativeTime } from '../../utils/date';
import type { Post } from '../../types';

export function PostCard({ post }: { post: Post }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const likeMutation = useMutation({
    mutationFn: async () => {
      if (post.liked_by_me) {
        await api.delete(`/posts/${post.id}/like`);
      } else {
        await api.post(`/posts/${post.id}/like`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['post', String(post.id)] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (post.saved_by_me) {
        await api.delete(`/saved/posts/${post.id}`);
      } else {
        await api.post(`/saved/posts/${post.id}`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['saved'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => api.delete(`/posts/${post.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
  });

  const handleShare = () => {
    const url = `${window.location.origin}/posts/${post.id}`;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <Card>
        <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
          <div className="flex items-center gap-3">
            <Link to={`/profile/${post.author.username}`}>
              <Avatar src={post.author.avatar_url} name={post.author.full_name} />
            </Link>
            <div>
              <Link
                to={`/profile/${post.author.username}`}
                className="text-[15px] font-bold text-ink hover:underline"
              >
                {post.author.full_name}
              </Link>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                <span>{formatRelativeTime(post.created_at)}</span>
                {post.hobby_name && (
                  <>
                    <span>·</span>
                    <Link to={`/hobbies/${post.hobby_slug}`}>
                      <Badge>{post.hobby_name}</Badge>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-wash hover:text-ink"
              aria-label="Post options"
            >
              <MoreHorizontal className="size-5" />
            </button>
            {menuOpen && (
              <div
                className="absolute right-0 z-10 mt-1 w-44 rounded-[14px] border border-edge bg-paper p-1.5 shadow-lg"
                onMouseLeave={() => setMenuOpen(false)}
              >
                {user && (user.id === post.author.id || user.role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      deleteMutation.mutate();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-3 py-2 text-xs font-bold text-ink hover:bg-wash"
                  >
                    <Trash2 className="size-4" /> Delete post
                  </button>
                )}
                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setReportOpen(true);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-3 py-2 text-xs font-bold text-muted hover:bg-wash hover:text-ink"
                  >
                    <Flag className="size-4" /> Report post
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-4 py-3 sm:px-5">
          {post.title && (
            <Link to={`/posts/${post.id}`} className="block">
              <h3 className="mb-1.5 font-editorial text-xl font-medium tracking-[-0.02em] text-ink hover:underline">
                {post.title}
              </h3>
            </Link>
          )}
          <p className="whitespace-pre-line text-[15px] leading-[1.58] text-ink">{post.body}</p>
          {post.tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {post.tags.map((tag) => (
                <span key={tag} className="text-xs font-semibold text-muted">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {post.media.length > 0 && (
          <div className="mx-4 mb-3 grid gap-2 sm:mx-5">
            {post.media.map((m) =>
              m.media_type === 'video' ? (
                <video
                  key={m.id}
                  src={m.url}
                  controls
                  className="max-h-96 w-full rounded-[12px] bg-night object-cover"
                />
              ) : (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLightboxUrl(m.url)}
                  className="block w-full cursor-zoom-in overflow-hidden rounded-[12px]"
                >
                  <img
                    src={m.url}
                    alt="Post attachment"
                    className="max-h-96 w-full object-cover transition-transform duration-300 hover:scale-[1.01]"
                  />
                </button>
              ),
            )}
          </div>
        )}

        <div className="flex items-center justify-between border-t border-edge px-3 py-2 sm:px-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!user || likeMutation.isPending}
              onClick={() => likeMutation.mutate()}
              className={`flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-bold transition-colors hover:bg-wash ${
                post.liked_by_me ? 'text-plum dark:text-blossom' : 'text-muted'
              }`}
            >
              <Heart className={`size-4 ${post.liked_by_me ? 'fill-current' : ''}`} />
              <span>{post.like_count}</span>
            </button>

            <Link
              to={`/posts/${post.id}`}
              className="flex min-h-9 items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-bold text-muted hover:bg-wash hover:text-ink"
            >
              <MessageCircle className="size-4" />
              <span>{post.comment_count}</span>
            </Link>

            <button
              type="button"
              onClick={handleShare}
              className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-bold text-muted hover:bg-wash hover:text-ink"
            >
              <Share2 className="size-4" />
              <span>{copied ? 'Copied' : 'Share'}</span>
            </button>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => saveMutation.mutate()}
              className={`flex size-9 cursor-pointer items-center justify-center rounded-[10px] transition-colors hover:bg-wash ${
                post.saved_by_me ? 'text-ink' : 'text-muted'
              }`}
              aria-label={post.saved_by_me ? 'Remove from saved' : 'Save post'}
            >
              <Bookmark className={`size-4 ${post.saved_by_me ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>
      </Card>

      <Modal open={Boolean(lightboxUrl)} onClose={() => setLightboxUrl(null)} maxWidth="max-w-2xl">
        {lightboxUrl && (
          <img
            src={lightboxUrl}
            alt="Full view"
            className="max-h-[80dvh] w-full rounded-[12px] object-contain"
          />
        )}
      </Modal>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="post"
        targetId={post.id}
        communityId={post.community_id}
      />
    </>
  );
}
