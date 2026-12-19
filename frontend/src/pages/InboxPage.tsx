import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Inbox as InboxIcon, Send } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { EmptyState } from '../components/ui/EmptyState';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/date';
import type { ChatMessage, Conversation } from '../types';

export function InboxPage() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [body, setBody] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);

  const { data: conversations = [] } = useQuery<Conversation[]>({
    queryKey: ['conversations'],
    queryFn: async () => (await api.get('/inbox/conversations')).data.data,
    refetchInterval: 10000,
  });

  const activeConvId = conversationId ? Number(conversationId) : conversations[0]?.id;

  const { data: messages = [] } = useQuery<ChatMessage[]>({
    queryKey: ['messages', activeConvId],
    queryFn: async () => (await api.get(`/inbox/conversations/${activeConvId}/messages`)).data.data,
    enabled: Boolean(activeConvId),
    refetchInterval: 5000,
  });

  const sendMutation = useMutation({
    mutationFn: async () =>
      api.post(`/inbox/conversations/${activeConvId}/messages`, {
        body,
        attachment_url: attachmentUrl,
      }),
    onSuccess: () => {
      setBody('');
      setAttachmentUrl(null);
      queryClient.invalidateQueries({ queryKey: ['messages', activeConvId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  const handleAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    const res = await api.post('/media/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    setAttachmentUrl(res.data.data.url);
  };

  const filteredConversations = conversations.filter((c) =>
    (c.participant?.full_name || '').toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <AppShell>
      <div className="space-y-4">
        <h1 className="font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
          Inbox
        </h1>

        <Card className="grid min-h-[530px] md:grid-cols-[280px_1fr]">
          {/* Left Conversation List */}
          <div className="border-b border-edge p-3 md:border-b-0 md:border-r">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations…"
              className="mb-3"
            />
            <div className="space-y-1">
              {filteredConversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => navigate(`/inbox/${c.id}`)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-[12px] p-2.5 text-left transition-colors ${
                    c.id === activeConvId ? 'bg-decant/40' : 'hover:bg-wash'
                  }`}
                >
                  <Avatar
                    src={c.participant?.avatar_url}
                    name={c.participant?.full_name || 'User'}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <p className="truncate text-sm font-bold text-ink">
                        {c.participant?.full_name || 'Maker'}
                      </p>
                      {c.unread_count > 0 && (
                        <span className="rounded-full bg-plum px-1.5 py-0.5 text-[10px] font-bold text-blossom">
                          {c.unread_count}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted">
                      {c.last_message?.body || 'No messages yet'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right Thread */}
          <div className="flex flex-col">
            {!activeConvId ? (
              <div className="flex flex-1 items-center justify-center p-6">
                <EmptyState
                  icon={<InboxIcon className="size-6" />}
                  title="No conversation selected"
                  description="Message a maker from their profile to start chatting."
                />
              </div>
            ) : (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  {messages.map((m) => {
                    const isMine = m.sender_id === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[75%] rounded-[14px] px-4 py-2.5 text-sm ${
                            isMine
                              ? 'bg-plum text-blossom'
                              : 'border border-edge bg-wash text-ink'
                          }`}
                        >
                          {m.attachment_url && (
                            <img
                              src={m.attachment_url}
                              alt="Attachment"
                              className="mb-2 max-h-48 rounded-lg object-cover"
                            />
                          )}
                          {m.body && <p>{m.body}</p>}
                        </div>
                        <span className="mt-1 text-[11px] text-muted">
                          {formatRelativeTime(m.created_at)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (body.trim() || attachmentUrl) sendMutation.mutate();
                  }}
                  className="flex items-center gap-2 border-t border-edge p-3"
                >
                  <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-wash hover:text-ink">
                    <ImagePlus className="size-5" />
                    <input type="file" accept="image/*" className="hidden" onChange={handleAttach} />
                  </label>
                  <Input
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Write a message…"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={(!body.trim() && !attachmentUrl) || sendMutation.isPending}
                  >
                    <Send className="size-4" /> Send
                  </Button>
                </form>
              </>
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
