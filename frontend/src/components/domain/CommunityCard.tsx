import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import type { Community } from '../../types';

export function CommunityCard({ community }: { community: Community }) {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const toggleJoin = useMutation({
    mutationFn: async () => {
      if (community.is_member) {
        await api.delete(`/communities/${community.slug}/join`);
      } else {
        await api.post(`/communities/${community.slug}/join`);
      }
    },
    onSuccess: async () => {
      await refreshUser();
      queryClient.invalidateQueries({ queryKey: ['communities'] });
      queryClient.invalidateQueries({ queryKey: ['my-communities'] });
      queryClient.invalidateQueries({ queryKey: ['community', community.slug] });
    },
  });

  return (
    <Card className="flex flex-col">
      <Link to={`/communities/${community.slug}`} className="block h-36 overflow-hidden bg-wash">
        {community.cover_url && (
          <img
            src={community.cover_url}
            alt={community.name}
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
          />
        )}
      </Link>
      <div className="flex flex-1 flex-col p-5">
        {community.category_name && (
          <div>
            <Badge>{community.category_name}</Badge>
          </div>
        )}
        <Link to={`/communities/${community.slug}`} className="mt-2.5 block">
          <h3 className="font-editorial text-2xl font-medium tracking-[-0.03em] text-ink hover:underline">
            {community.name}
          </h3>
        </Link>
        <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">
          {community.description}
        </p>
        <div className="mt-4 flex items-center justify-between gap-2 pt-2">
          <span className="text-xs font-bold text-ink">
            {community.member_count} {community.member_count === 1 ? 'member' : 'members'}
          </span>
          {user ? (
            <Button
              variant={community.is_member ? 'soft' : 'outline'}
              size="sm"
              disabled={toggleJoin.isPending}
              onClick={() => toggleJoin.mutate()}
            >
              {community.is_member ? 'Joined' : 'Join community'}
            </Button>
          ) : (
            <Link to={`/communities/${community.slug}`}>
              <Button variant="outline" size="sm">
                View room
              </Button>
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}
