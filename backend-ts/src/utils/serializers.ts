import type {
  Category,
  Challenge,
  Comment,
  Community,
  CustomTag,
  Hobby,
  HobbyRecord,
  HobbySpace,
  LearningGoal,
  LearningJourney,
  LearningNote,
  Message,
  Milestone,
  Notification,
  Post,
  PostMedia,
  Project,
  RecordComment,
  RecordMedia,
  RecordTag,
  Resource,
  User,
  UserProfile,
} from '@prisma/client';
import { signCoverUrlIfNeeded, signMediaUrlIfNeeded } from '../services/storage.js';

export type UserWithProfile = User & { profile: UserProfile | null };

export function serializeUserSummary(user: UserWithProfile) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    full_name: user.profile?.fullName ?? user.username,
    bio: user.profile?.bio ?? '',
    location: user.profile?.location ?? '',
    avatar_url: signCoverUrlIfNeeded(user.profile?.avatarUrl),
    cover_url: signCoverUrlIfNeeded(user.profile?.coverUrl),
    created_at: user.createdAt.toISOString(),
  };
}

export function serializeCategory(
  category: Category & {
    hobbies?: { id: number }[];
    _count?: { hobbies?: number };
  },
) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    icon: category.icon,
    sort_order: category.sortOrder,
    hobby_count: category._count?.hobbies ?? category.hobbies?.length ?? 0,
  };
}

export function serializeHobby(
  hobby: Hobby & {
    category?: Category | null;
    communities?: { id: number }[];
    _count?: { userHobbies?: number; communities?: number };
  },
) {
  return {
    id: hobby.id,
    category_id: hobby.categoryId,
    category_name: hobby.category?.name ?? null,
    category_slug: hobby.category?.slug ?? null,
    name: hobby.name,
    slug: hobby.slug,
    description: hobby.description,
    cover_url: hobby.coverUrl,
    community_count: hobby._count?.communities ?? hobby.communities?.length ?? 0,
    explorer_count: hobby._count?.userHobbies ?? 0,
  };
}

export function serializeCommunity(
  community: Community & {
    hobby?: (Hobby & { category?: Category | null }) | null;
    members?: { userId: number }[];
    _count?: { members?: number };
  },
  currentUserId: number | null = null,
) {
  const isMember =
    currentUserId !== null &&
    Boolean(community.members?.some((m) => m.userId === currentUserId));

  return {
    id: community.id,
    hobby_id: community.hobbyId,
    hobby_name: community.hobby?.name ?? null,
    hobby_slug: community.hobby?.slug ?? null,
    category_name: community.hobby?.category?.name ?? null,
    category_slug: community.hobby?.category?.slug ?? null,
    name: community.name,
    slug: community.slug,
    description: community.description,
    cover_url: community.coverUrl,
    rules: community.rules,
    is_featured: community.isFeatured,
    member_count: community._count?.members ?? community.members?.length ?? 0,
    is_member: isMember,
    created_at: community.createdAt.toISOString(),
  };
}

export function serializeSpace(
  space: HobbySpace & {
    owner?: UserWithProfile | null;
    records?: { visibility: string; isRemoved: boolean }[];
    projects?: { visibility: string }[];
  },
  currentUserId: number | null = null,
) {
  const isOwner = currentUserId !== null && currentUserId === space.userId;
  const visibleRecords = (space.records ?? []).filter(
    (r) => !r.isRemoved && (isOwner || r.visibility === 'public'),
  );
  const visibleProjects = (space.projects ?? []).filter(
    (p) => isOwner || p.visibility === 'public',
  );

  return {
    id: space.id,
    user_id: space.userId,
    owner: space.owner ? serializeUserSummary(space.owner) : null,
    name: space.name,
    slug: space.slug,
    description: space.description,
    cover_url: signCoverUrlIfNeeded(space.coverUrl),
    icon: space.icon,
    started_at: space.startedAt ? space.startedAt.toISOString().slice(0, 10) : null,
    visibility: space.visibility,
    tags: Array.isArray(space.tags) ? space.tags : [],
    record_count: visibleRecords.length,
    project_count: visibleProjects.length,
    is_owner: isOwner,
    created_at: space.createdAt.toISOString(),
    updated_at: space.updatedAt.toISOString(),
  };
}

export function serializeJourney(
  journey: LearningJourney & {
    user?: UserWithProfile | null;
    hobby?: Hobby | null;
    goals?: LearningGoal[];
    milestones?: Milestone[];
    notes?: LearningNote[];
  },
  includeDetails = false,
) {
  const milestones = journey.milestones ?? [];
  const totalMilestones = milestones.length;
  const completedMilestones = milestones.filter((m) => m.isCompleted).length;
  const progressPercent =
    totalMilestones === 0 ? 0 : Math.round((completedMilestones / totalMilestones) * 100);

  const base = {
    id: journey.id,
    user_id: journey.userId,
    hobby_space_id: journey.hobbySpaceId,
    author: journey.user ? serializeUserSummary(journey.user) : null,
    hobby_id: journey.hobbyId,
    hobby_name: journey.hobby?.name ?? null,
    hobby_slug: journey.hobby?.slug ?? null,
    title: journey.title,
    description: journey.description,
    status: journey.status,
    visibility: journey.visibility,
    start_date: journey.startDate ? journey.startDate.toISOString().slice(0, 10) : null,
    target_date: journey.targetDate ? journey.targetDate.toISOString().slice(0, 10) : null,
    completed_at: journey.completedAt ? journey.completedAt.toISOString() : null,
    progress_percent: progressPercent,
    total_milestones: totalMilestones,
    completed_milestones: completedMilestones,
    created_at: journey.createdAt.toISOString(),
    updated_at: journey.updatedAt.toISOString(),
  };

  if (!includeDetails) return base;

  return {
    ...base,
    goals: (journey.goals ?? []).map((g) => ({
      id: g.id,
      journey_id: g.journeyId,
      title: g.title,
      is_achieved: g.isAchieved,
      sort_order: g.sortOrder,
    })),
    milestones: milestones.map((m) => ({
      id: m.id,
      journey_id: m.journeyId,
      title: m.title,
      description: m.description,
      is_completed: m.isCompleted,
      completed_at: m.completedAt ? m.completedAt.toISOString() : null,
      evidence_url: signCoverUrlIfNeeded(m.evidenceUrl),
      sort_order: m.sortOrder,
    })),
    notes: (journey.notes ?? []).map((n) => ({
      id: n.id,
      journey_id: n.journeyId,
      milestone_id: n.milestoneId,
      content: n.content,
      image_url: signCoverUrlIfNeeded(n.imageUrl),
      created_at: n.createdAt.toISOString(),
    })),
  };
}

export function serializeProject(
  project: Project & {
    hobbySpace?: { name: string } | null;
    owner?: UserWithProfile | null;
    records?: { visibility: string; isRemoved: boolean }[];
  },
  currentUserId: number | null = null,
) {
  const isOwner = currentUserId !== null && currentUserId === project.userId;
  const visibleRecords = (project.records ?? []).filter(
    (r) => !r.isRemoved && (isOwner || r.visibility === 'public'),
  );

  return {
    id: project.id,
    hobby_space_id: project.hobbySpaceId,
    hobby_space_name: project.hobbySpace?.name ?? null,
    user_id: project.userId,
    owner: project.owner ? serializeUserSummary(project.owner) : null,
    title: project.title,
    description: project.description,
    cover_url: signCoverUrlIfNeeded(project.coverUrl),
    status: project.status,
    visibility: project.visibility,
    record_count: visibleRecords.length,
    is_owner: isOwner,
    created_at: project.createdAt.toISOString(),
    updated_at: project.updatedAt.toISOString(),
  };
}

export function serializeRecord(
  record: HobbyRecord & {
    hobbySpace?: { name: string } | null;
    project?: { title: string } | null;
    owner?: UserWithProfile | null;
    media?: RecordMedia[];
    recordTags?: (RecordTag & { tag: CustomTag })[];
    likes?: { userId: number }[];
    comments?: { isRemoved: boolean }[];
  },
  currentUserId: number | null = null,
) {
  const isOwner = currentUserId !== null && currentUserId === record.userId;
  const likedByMe =
    currentUserId !== null &&
    Boolean(record.likes?.some((l) => l.userId === currentUserId));

  return {
    id: record.id,
    hobby_space_id: record.hobbySpaceId,
    hobby_space_name: record.hobbySpace?.name ?? null,
    project_id: record.projectId,
    project_title: record.project?.title ?? null,
    user_id: record.userId,
    author: record.owner ? serializeUserSummary(record.owner) : null,
    title: record.title,
    notes: record.notes,
    record_type: record.recordType,
    external_link: record.externalLink,
    activity_date: record.activityDate ? record.activityDate.toISOString().slice(0, 10) : null,
    visibility: record.visibility,
    tags: (record.recordTags ?? []).map((rt) => rt.tag.name),
    media: (record.media ?? []).map((m) => ({
      id: m.id,
      provider: m.provider,
      public_id: m.publicId,
      media_type: m.mediaType,
      url: signMediaUrlIfNeeded(m.provider, m.publicId, m.url, m.mediaType),
      mime_type: m.mimeType,
      format: m.format,
      file_size: m.fileSize,
      width: m.width,
      height: m.height,
      duration: m.duration,
      sort_order: m.sortOrder,
    })),
    like_count: record.likes?.length ?? 0,
    comment_count: (record.comments ?? []).filter((c) => !c.isRemoved).length,
    liked_by_me: likedByMe,
    saved_by_me: false,
    is_owner: isOwner,
    created_at: record.createdAt.toISOString(),
    updated_at: record.updatedAt.toISOString(),
  };
}

export function serializePost(
  post: Post & {
    author?: UserWithProfile | null;
    hobby?: Hobby | null;
    community?: Community | null;
    media?: PostMedia[];
    reactions?: { userId: number; reactionType?: string }[];
    comments?: { isRemoved: boolean }[];
    savedPosts?: { userId: number }[];
  },
  currentUserId: number | null = null,
) {
  const likedByMe =
    currentUserId !== null &&
    Boolean(post.reactions?.some((r) => r.userId === currentUserId));
  const savedByMe =
    currentUserId !== null &&
    Boolean(post.savedPosts?.some((s) => s.userId === currentUserId));

  return {
    id: post.id,
    author: post.author ? serializeUserSummary(post.author) : null,
    hobby_id: post.hobbyId,
    hobby_name: post.hobby?.name ?? null,
    hobby_slug: post.hobby?.slug ?? null,
    community_id: post.communityId,
    community_name: post.community?.name ?? null,
    community_slug: post.community?.slug ?? null,
    title: post.title,
    body: post.body,
    post_type: post.postType,
    visibility: post.visibility,
    tags: Array.isArray(post.tags) ? post.tags : [],
    media: (post.media ?? []).map((m) => ({
      id: m.id,
      provider: m.provider,
      public_id: m.publicId,
      media_type: m.mediaType,
      url: signMediaUrlIfNeeded(m.provider, m.publicId, m.url, m.mediaType),
      mime_type: m.mimeType,
      format: m.format,
      file_size: m.fileSize,
      width: m.width,
      height: m.height,
      duration: m.duration,
      sort_order: m.sortOrder,
    })),
    like_count: post.reactions?.length ?? 0,
    comment_count: (post.comments ?? []).filter((c) => !c.isRemoved).length,
    liked_by_me: likedByMe,
    saved_by_me: savedByMe,
    created_at: post.createdAt.toISOString(),
    updated_at: post.updatedAt.toISOString(),
  };
}

export type CommentWithReplies = Comment & {
  author?: UserWithProfile | null;
  replies?: CommentWithReplies[];
};

export function serializePostComment(comment: CommentWithReplies): Record<string, unknown> {
  return {
    id: comment.id,
    post_id: comment.postId,
    parent_id: comment.parentId,
    author: comment.author ? serializeUserSummary(comment.author) : null,
    body: comment.body,
    created_at: comment.createdAt.toISOString(),
    updated_at: comment.updatedAt.toISOString(),
    replies: (comment.replies ?? [])
      .filter((r) => !r.isRemoved)
      .map((r) => serializePostComment(r)),
  };
}

export type RecordCommentWithReplies = RecordComment & {
  author?: UserWithProfile | null;
  replies?: RecordCommentWithReplies[];
};

export function serializeRecordComment(
  comment: RecordCommentWithReplies,
): Record<string, unknown> {
  return {
    id: comment.id,
    record_id: comment.recordId,
    parent_id: comment.parentId,
    author: comment.author ? serializeUserSummary(comment.author) : null,
    body: comment.body,
    created_at: comment.createdAt.toISOString(),
    updated_at: comment.updatedAt.toISOString(),
    replies: (comment.replies ?? [])
      .filter((r) => !r.isRemoved)
      .map((r) => serializeRecordComment(r)),
  };
}

export function serializeChallenge(
  challenge: Challenge & {
    hobby?: Hobby | null;
    community?: Community | null;
    participants?: { userId: number }[];
    savedChallenges?: { userId: number }[];
  },
  currentUserId: number | null = null,
) {
  const today = new Date().toISOString().slice(0, 10);
  const startStr = challenge.startDate.toISOString().slice(0, 10);
  const endStr = challenge.endDate.toISOString().slice(0, 10);
  const phase = endStr < today ? 'completed' : startStr > today ? 'upcoming' : 'active';

  return {
    id: challenge.id,
    slug: challenge.slug,
    title: challenge.title,
    description: challenge.description,
    cover_url: challenge.coverUrl,
    hobby_id: challenge.hobbyId,
    hobby_name: challenge.hobby?.name ?? null,
    hobby_slug: challenge.hobby?.slug ?? null,
    community_id: challenge.communityId,
    community_name: challenge.community?.name ?? null,
    how_it_works: Array.isArray(challenge.howItWorks) ? challenge.howItWorks : [],
    start_date: startStr,
    end_date: endStr,
    phase,
    is_featured: challenge.isFeatured,
    participant_count: challenge.participants?.length ?? 0,
    is_joined:
      currentUserId !== null &&
      Boolean(challenge.participants?.some((p) => p.userId === currentUserId)),
    saved_by_me:
      currentUserId !== null &&
      Boolean(challenge.savedChallenges?.some((s) => s.userId === currentUserId)),
  };
}

export function serializeResource(
  resource: Resource & {
    hobby?: Hobby | null;
    community?: Community | null;
    author?: UserWithProfile | null;
    savedResources?: { userId: number }[];
  },
  currentUserId: number | null = null,
) {
  return {
    id: resource.id,
    title: resource.title,
    description: resource.description,
    resource_type: resource.resourceType,
    external_url: resource.externalUrl,
    hobby_id: resource.hobbyId,
    hobby_name: resource.hobby?.name ?? null,
    hobby_slug: resource.hobby?.slug ?? null,
    community_id: resource.communityId,
    community_name: resource.community?.name ?? null,
    author: resource.author ? serializeUserSummary(resource.author) : null,
    saved_by_me:
      currentUserId !== null &&
      Boolean(resource.savedResources?.some((s) => s.userId === currentUserId)),
    created_at: resource.createdAt.toISOString(),
  };
}

export function serializeMessage(
  msg: Message & {
    sender?: UserWithProfile | null;
  },
) {
  return {
    id: msg.id,
    conversation_id: msg.conversationId,
    sender_id: msg.senderId,
    sender: msg.sender ? serializeUserSummary(msg.sender) : null,
    body: msg.body,
    attachment_url: signCoverUrlIfNeeded(msg.attachmentUrl),
    created_at: msg.createdAt.toISOString(),
  };
}

export function serializeNotification(
  notif: Notification & {
    actor?: UserWithProfile | null;
  },
) {
  return {
    id: notif.id,
    notification_type: notif.notificationType,
    entity_type: notif.entityType,
    entity_id: notif.entityId,
    summary: notif.summary,
    is_read: notif.isRead,
    actor: notif.actor ? serializeUserSummary(notif.actor) : null,
    created_at: notif.createdAt.toISOString(),
  };
}
