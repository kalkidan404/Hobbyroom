export interface UserSummary {
  id: number;
  username: string;
  role: 'user' | 'moderator' | 'admin';
  full_name: string;
  bio: string;
  location: string;
  avatar_url: string | null;
  cover_url: string | null;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  sort_order: number;
  hobby_count: number;
}

export interface Hobby {
  id: number;
  category_id: number;
  category_name: string | null;
  category_slug: string | null;
  name: string;
  slug: string;
  description: string;
  cover_url: string | null;
  community_count: number;
  explorer_count?: number;
}

export interface Community {
  id: number;
  hobby_id: number;
  hobby_name: string | null;
  hobby_slug: string | null;
  category_name: string | null;
  category_slug: string | null;
  name: string;
  slug: string;
  description: string;
  cover_url: string | null;
  rules: string;
  is_featured: boolean;
  member_count: number;
  is_member: boolean;
  created_at: string;
}

export interface AuthUser extends UserSummary {
  email: string;
  onboarding_completed: boolean;
  profile_visibility: 'public' | 'followers' | 'private';
  allow_messages_from: 'everyone' | 'following' | 'none';
  hobbies: Hobby[];
  communities: Community[];
}

export interface PostMedia {
  id: number;
  provider?: string;
  public_id?: string | null;
  media_type: 'image' | 'video';
  url: string;
  mime_type: string;
  format?: string | null;
  file_size: number;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  sort_order: number;
}

export interface Post {
  id: number;
  author: UserSummary;
  hobby_id: number | null;
  hobby_name: string | null;
  hobby_slug: string | null;
  community_id: number | null;
  community_name: string | null;
  community_slug: string | null;
  title: string | null;
  body: string;
  post_type: 'post' | 'discussion' | 'progress';
  visibility: 'public' | 'community' | 'followers' | 'private';
  tags: string[];
  media: PostMedia[];
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
  created_at: string;
  updated_at: string;
}

export interface CommentItem {
  id: number;
  post_id: number;
  parent_id: number | null;
  author: UserSummary;
  body: string;
  created_at: string;
  replies: CommentItem[];
}

export interface Milestone {
  id: number;
  journey_id: number;
  title: string;
  description: string;
  is_completed: boolean;
  completed_at: string | null;
  evidence_url: string | null;
  sort_order: number;
}

export interface LearningNote {
  id: number;
  journey_id: number;
  milestone_id: number | null;
  content: string;
  image_url: string | null;
  created_at: string;
}

export interface LearningJourney {
  id: number;
  user_id: number;
  author: UserSummary | null;
  hobby_id: number | null;
  hobby_name: string | null;
  hobby_slug: string | null;
  title: string;
  description: string;
  status: 'active' | 'completed' | 'paused';
  visibility: 'public' | 'private';
  start_date: string | null;
  target_date: string | null;
  completed_at: string | null;
  progress_percent: number;
  total_milestones: number;
  completed_milestones: number;
  goals?: { id: number; title: string; is_achieved: boolean }[];
  milestones?: Milestone[];
  notes?: LearningNote[];
  created_at: string;
  updated_at: string;
}

export interface Challenge {
  id: number;
  slug: string;
  title: string;
  description: string;
  cover_url: string | null;
  hobby_id: number;
  hobby_name: string | null;
  hobby_slug: string | null;
  community_id: number | null;
  community_name: string | null;
  how_it_works: string[];
  start_date: string;
  end_date: string;
  phase: 'active' | 'upcoming' | 'completed';
  is_featured: boolean;
  participant_count: number;
  is_joined: boolean;
  saved_by_me: boolean;
  participants?: (UserSummary & { status: string })[];
  submissions?: {
    id: number;
    user: UserSummary;
    notes: string;
    media_url: string | null;
    created_at: string;
  }[];
}

export interface ResourceItem {
  id: number;
  title: string;
  description: string;
  resource_type: 'article' | 'tutorial' | 'book' | 'video' | 'guide';
  external_url: string;
  hobby_id: number;
  hobby_name: string | null;
  hobby_slug: string | null;
  community_id: number | null;
  community_name: string | null;
  author: UserSummary;
  saved_by_me: boolean;
  created_at: string;
}

export interface Conversation {
  id: number;
  participant: UserSummary | null;
  last_message: ChatMessage | null;
  unread_count: number;
  updated_at: string;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  sender_id: number;
  sender: UserSummary | null;
  body: string;
  attachment_url: string | null;
  created_at: string;
}

export interface HobbySpace {
  id: number;
  user_id: number;
  owner: UserSummary | null;
  name: string;
  slug: string;
  description: string;
  cover_url: string | null;
  icon: string;
  started_at: string | null;
  visibility: 'private' | 'public' | 'followers';
  tags: string[];
  record_count: number;
  project_count: number;
  is_owner: boolean;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: number;
  hobby_space_id: number;
  hobby_space_name: string | null;
  user_id: number;
  owner: UserSummary | null;
  title: string;
  description: string;
  cover_url: string | null;
  status: 'active' | 'completed' | 'paused';
  visibility: 'private' | 'public' | 'followers';
  record_count: number;
  is_owner: boolean;
  records?: HobbyRecord[];
  created_at: string;
  updated_at: string;
}

export interface ActivityDay {
  date: string;
  count: number;
}

export interface SpaceActivityResponse {
  space_id: number;
  year: number;
  available_years: number[];
  started_at: string | null;
  total_records: number;
  total_projects: number;
  completed_projects: number;
  first_activity_date: string | null;
  last_activity_date: string | null;
  total_records_in_year: number;
  active_days_in_year: number;
  days: ActivityDay[];
}

export interface AggregatedActivityDay {
  date: string;
  count: number;
  spaces: { space_id: number; space_name: string; count: number }[];
}

export interface AggregatedActivityResponse {
  year: number;
  available_years: number[];
  total_spaces: number;
  total_records: number;
  total_projects: number;
  completed_projects: number;
  first_activity_date: string | null;
  last_activity_date: string | null;
  total_records_in_year: number;
  active_days_in_year: number;
  days: AggregatedActivityDay[];
}

export interface HobbyRecord {
  id: number;
  hobby_space_id: number;
  hobby_space_name: string | null;
  project_id: number | null;
  project_title: string | null;
  user_id: number;
  author: UserSummary | null;
  title: string;
  notes: string;
  record_type: string | null;
  external_link: string | null;
  activity_date: string | null;
  visibility: 'private' | 'public' | 'followers';
  tags: string[];
  media: PostMedia[];
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
  is_owner: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: number;
  notification_type: string;
  entity_type: string | null;
  entity_id: number | null;
  summary: string;
  is_read: boolean;
  actor: UserSummary | null;
  created_at: string;
}
