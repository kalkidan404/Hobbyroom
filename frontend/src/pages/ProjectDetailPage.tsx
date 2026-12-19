import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Globe, Lock, Plus } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { RecordCard } from '../components/domain/RecordCard';
import { CreateRecordModal } from '../components/domain/CreateRecordModal';
import { api } from '../services/api';
import type { Project } from '../types';

export function ProjectDetailPage() {
  const { projectId } = useParams();
  const [recordModalOpen, setRecordModalOpen] = useState(false);

  const { data: project, isLoading, isError } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: async () => (await api.get(`/projects/${projectId}`)).data.data,
  });

  if (isLoading) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">Loading project…</Card>
      </AppShell>
    );
  }

  if (isError || !project) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">
          This project is private or unavailable.
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to={`/my-hobbies/${project.hobby_space_id}`}
          className="inline-block text-xs font-bold text-muted hover:text-ink"
        >
          ← Back to {project.hobby_space_name || 'Hobby Space'}
        </Link>

        <Card className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex gap-2">
                <Badge>{project.status}</Badge>
                <Badge>
                  {project.visibility === 'private' ? (
                    <>
                      <Lock className="size-3" /> Private
                    </>
                  ) : (
                    <>
                      <Globe className="size-3" /> Public
                    </>
                  )}
                </Badge>
              </div>
              <h1 className="mt-2 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
                {project.title}
              </h1>
              {project.description && (
                <p className="mt-2 max-w-2xl text-sm text-muted">{project.description}</p>
              )}
            </div>
            {project.is_owner && (
              <Button variant="primary" onClick={() => setRecordModalOpen(true)}>
                <Plus className="size-4" /> Add record to project
              </Button>
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <h2 className="font-editorial text-2xl font-medium text-ink">
            Project Records ({project.records?.length || 0})
          </h2>
          {(project.records || []).length === 0 ? (
            <Card className="p-6 text-sm text-muted">No records in this project yet.</Card>
          ) : (
            project.records?.map((r) => (
              <RecordCard key={r.id} record={r} showAuthor={false} />
            ))
          )}
        </div>
      </div>

      <CreateRecordModal
        open={recordModalOpen}
        onClose={() => setRecordModalOpen(false)}
        defaultSpaceId={project.hobby_space_id}
        defaultProjectId={project.id}
      />
    </AppShell>
  );
}
