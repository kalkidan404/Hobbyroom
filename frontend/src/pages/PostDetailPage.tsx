import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PostCard } from '../components/domain/PostCard';
import { ReportModal } from '../components/domain/ReportModal';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/date';
import type { CommentItem, Post } from '../types';

export function PostDetailPage() {
  const { postId } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [commentBody, setCommentBody] = useState('');
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [reportTarget, setReportTarget] = useState<number | null>(null);

  const { data: post, isLoading } = useQuery<Post>({
    queryKey: ['post', postId],
    queryFn: async () => (await api.get(`/posts/${postId}`)).data.data,
  });

  const { data: comments = [] } = useQuery<CommentItem[]>({
    queryKey: ['post-comments', postId],
    queryFn: async () => (await api.get(`/posts/${postId}/comments`)).data.data,
  });

  const commentMutation = useMutation({
    mutationFn: async (payload: { body: string; parent_id?: number }) =>
      api.post(`/posts/${postId}/comments`, payload),
    onSuccess: () => {
      setCommentBody('');
      setReplyBody('');
      setReplyTo(null);
      queryClient.invalidateQueries({ queryKey: ['post-comments', postId] });
      queryClient.invalidateQueries({ queryKey: ['post', postId] });
    },
  });

  if (isLoading || !post) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">Loading post…</Card>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <Link to="/home" className="inline-block text-xs font-bold text-muted hover:text-ink">
          ← Back to feed
        </Link>

        <PostCard post={post} />

        <Card className="p-5 sm:p-6">
          <h2 className="font-editorial text-2xl font-medium text-ink">Conversation</h2>

          {user && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (commentBody.trim()) commentMutation.mutate({ body: commentBody });
              }}
              className="mt-4 flex gap-2"
            >
              <Input
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Write a comment…"
              />
              <Button type="submit" variant="primary" disabled={!commentBody.trim()}>
                Post comment
              </Button>
            </form>
          )}

          <div className="mt-5 space-y-4">
            {comments.length === 0 ? (
              <p className="text-sm text-muted">No comments yet. Start the conversation!</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="space-y-2 border-b border-edge pb-4 last:border-b-0">
                  <div className="flex items-start gap-3">
                    <Avatar src={c.author.avatar_url} name={c.author.full_name} size="sm" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/profile/${c.author.username}`}
                          className="text-sm font-bold text-ink hover:underline"
                        >
                          {c.author.full_name}
                        </Link>
                        <span className="text-xs text-muted">
                          {formatRelativeTime(c.created_at)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-ink">{c.body}</p>
                      {user && (
                        <div className="mt-1.5 flex gap-3 text-xs font-bold text-muted">
                          <button
                            type="button"
                            onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}
                            className="cursor-pointer hover:text-ink"
                          >
                            Reply
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportTarget(c.id)}
                            className="flex cursor-pointer items-center gap-1 hover:text-ink"
                          >
                            <Flag className="size-3" /> Report
                          </button>
                        </div>
                      )}

                      {replyTo === c.id && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (replyBody.trim()) {
                              commentMutation.mutate({ body: replyBody, parent_id: c.id });
                            }
                          }}
                          className="mt-2 flex gap-2"
                        >
                          <Input
                            value={replyBody}
                            onChange={(e) => setReplyBody(e.target.value)}
                            placeholder="Write a reply…"
                          />
                          <Button type="submit" size="sm" variant="soft">
                            Reply
                          </Button>
                        </form>
                      )}

                      {c.replies.length > 0 && (
                        <div className="mt-3 space-y-2 border-l-2 border-edge pl-4">
                          {c.replies.map((r) => (
                            <div key={r.id} className="flex items-start gap-2.5">
                              <Avatar src={r.author.avatar_url} name={r.author.full_name} size="sm" />
                              <div>
                                <span className="text-xs font-bold text-ink">
                                  {r.author.full_name}
                                </span>{' '}
                                <span className="text-xs text-muted">
                                  {formatRelativeTime(r.created_at)}
                                </span>
                                <p className="text-sm text-ink">{r.body}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <ReportModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType="comment"
        targetId={reportTarget || 0}
      />
    </AppShell>
  );
}
