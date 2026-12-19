import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { RecordCard } from '../components/domain/RecordCard';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/date';
import type { HobbyRecord } from '../types';

interface RecordCommentItem {
  id: number;
  body: string;
  created_at: string;
  author: { id: number; username: string; full_name: string; avatar_url: string | null };
  replies: RecordCommentItem[];
}

export function RecordDetailPage() {
  const { recordId } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [commentBody, setCommentBody] = useState('');

  const { data: record, isLoading, isError } = useQuery<HobbyRecord>({
    queryKey: ['record', recordId],
    queryFn: async () => (await api.get(`/records/${recordId}`)).data.data,
  });

  const { data: comments = [] } = useQuery<RecordCommentItem[]>({
    queryKey: ['record-comments', recordId],
    queryFn: async () => (await api.get(`/records/${recordId}/comments`)).data.data,
    enabled: Boolean(record && record.visibility === 'public'),
  });

  const commentMutation = useMutation({
    mutationFn: async () =>
      api.post(`/records/${recordId}/comments`, { body: commentBody }),
    onSuccess: () => {
      setCommentBody('');
      queryClient.invalidateQueries({ queryKey: ['record-comments', recordId] });
      queryClient.invalidateQueries({ queryKey: ['record', recordId] });
    },
  });

  if (isLoading) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">Loading record…</Card>
      </AppShell>
    );
  }

  if (isError || !record) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">
          This record is private or unavailable.
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <Link
          to={`/my-hobbies/${record.hobby_space_id}`}
          className="inline-block text-xs font-bold text-muted hover:text-ink"
        >
          ← Back to {record.hobby_space_name || 'Hobby Space'}
        </Link>

        <RecordCard record={record} />

        {record.visibility === 'public' && (
          <Card className="p-5 sm:p-6">
            <h2 className="font-editorial text-2xl font-medium text-ink">Comments</h2>
            {user && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (commentBody.trim()) commentMutation.mutate();
                }}
                className="mt-4 flex gap-2"
              >
                <Input
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Write a comment…"
                />
                <Button type="submit" variant="primary" disabled={!commentBody.trim()}>
                  Comment
                </Button>
              </form>
            )}

            <div className="mt-5 space-y-4">
              {comments.length === 0 ? (
                <p className="text-sm text-muted">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-3 border-b border-edge pb-3 last:border-b-0">
                    <Avatar src={c.author.avatar_url} name={c.author.full_name} size="sm" />
                    <div>
                      <span className="text-sm font-bold text-ink">{c.author.full_name}</span>{' '}
                      <span className="text-xs text-muted">{formatRelativeTime(c.created_at)}</span>
                      <p className="mt-1 text-sm text-ink">{c.body}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
