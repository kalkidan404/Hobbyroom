import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Calendar,
  ExternalLink,
  FolderKanban,
  Globe,
  Heart,
  Lock,
  MessageCircle,
  Trash2,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatCalendarDate } from '../../utils/date';
import type { HobbyRecord } from '../../types';

export function RecordCard({
  record,
  showAuthor = true,
}: {
  record: HobbyRecord;
  showAuthor?: boolean;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const likeMutation = useMutation({
    mutationFn: async () => {
      if (record.liked_by_me) {
        await api.delete(`/records/${record.id}/like`);
      } else {
        await api.post(`/records/${record.id}/like`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['record', String(record.id)] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (record.saved_by_me) {
        await api.delete(`/saved/records/${record.id}`);
      } else {
        await api.post(`/saved/records/${record.id}`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['saved'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => api.delete(`/records/${record.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['my-spaces'] });
      queryClient.invalidateQueries({ queryKey: ['space', String(record.hobby_space_id)] });
    },
  });

  return (
    <>
      <Card>
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            {showAuthor && record.author && (
              <Link
                to={`/profile/${record.author.username}`}
                className="mr-1 inline-flex items-center gap-2 text-xs font-bold text-ink hover:underline"
              >
                <Avatar src={record.author.avatar_url} name={record.author.full_name} size="sm" />
                <span>{record.author.full_name}</span>
              </Link>
            )}
            {record.hobby_space_name && (
              <Link to={`/my-hobbies/${record.hobby_space_id}`}>
                <Badge>{record.hobby_space_name}</Badge>
              </Link>
            )}
            {record.project_title && (
              <Link to={`/projects/${record.project_id}`}>
                <Badge>
                  <FolderKanban className="size-3" /> {record.project_title}
                </Badge>
              </Link>
            )}
            {record.record_type && <Badge>{record.record_type}</Badge>}
          </div>

          <div className="flex items-center gap-1.5">
            <Badge>
              {record.visibility === 'private' ? (
                <>
                  <Lock className="size-3" /> Private
                </>
              ) : record.visibility === 'followers' ? (
                <>
                  <Globe className="size-3" /> Followers
                </>
              ) : (
                <>
                  <Globe className="size-3" /> Public
                </>
              )}
            </Badge>
            {record.is_owner && (
              <button
                type="button"
                onClick={() => deleteMutation.mutate()}
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-wash hover:text-ink"
                aria-label="Delete record"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5">
          {record.activity_date && (
            <p className="mb-1 inline-flex items-center gap-1.5 text-xs font-bold text-muted">
              <Calendar className="size-3.5" />
              {formatCalendarDate(record.activity_date)}
            </p>
          )}
          {record.title && (
            <Link to={`/records/${record.id}`} className="block">
              <h3 className="font-editorial text-2xl font-medium tracking-[-0.025em] text-ink hover:underline">
                {record.title}
              </h3>
            </Link>
          )}
          {record.notes && (
            <p className="mt-1.5 whitespace-pre-line text-[15px] leading-[1.6] text-ink">
              {record.notes}
            </p>
          )}
          {record.external_link && (
            <a
              href={record.external_link}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-ink hover:underline"
            >
              <ExternalLink className="size-3.5" /> {record.external_link}
            </a>
          )}
          {record.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {record.tags.map((t) => (
                <span key={t} className="text-xs font-semibold text-muted">
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>

        {record.media.length > 0 && (
          <div className="mx-5 mb-3 grid gap-2 sm:grid-cols-2">
            {record.media.map((m) =>
              m.media_type === 'video' ? (
                <video
                  key={m.id}
                  src={m.url}
                  controls
                  className="max-h-80 w-full rounded-[12px] bg-night object-cover"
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
                    alt="Record attachment"
                    className="max-h-80 w-full object-cover transition-transform duration-300 hover:scale-[1.01]"
                  />
                </button>
              ),
            )}
          </div>
        )}

        {record.visibility === 'public' && (
          <div className="flex items-center justify-between border-t border-edge px-4 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!user || likeMutation.isPending}
                onClick={() => likeMutation.mutate()}
                className={`flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-bold transition-colors hover:bg-wash ${
                  record.liked_by_me ? 'text-plum dark:text-blossom' : 'text-muted'
                }`}
              >
                <Heart className={`size-4 ${record.liked_by_me ? 'fill-current' : ''}`} />
                <span>{record.like_count}</span>
              </button>
              <Link
                to={`/records/${record.id}`}
                className="flex min-h-9 items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-bold text-muted hover:bg-wash hover:text-ink"
              >
                <MessageCircle className="size-4" />
                <span>{record.comment_count}</span>
              </Link>
            </div>
            {user && (
              <button
                type="button"
                onClick={() => saveMutation.mutate()}
                className={`flex size-9 cursor-pointer items-center justify-center rounded-[10px] hover:bg-wash ${
                  record.saved_by_me ? 'text-ink' : 'text-muted'
                }`}
                aria-label="Save record"
              >
                <Bookmark className={`size-4 ${record.saved_by_me ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>
        )}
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
    </>
  );
}
