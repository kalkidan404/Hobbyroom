-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "username" VARCHAR(64) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" VARCHAR(20) NOT NULL DEFAULT 'user',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_suspended" BOOLEAN NOT NULL DEFAULT false,
    "onboarding_completed" BOOLEAN NOT NULL DEFAULT false,
    "reset_token" VARCHAR(128),
    "reset_token_expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "bio" TEXT NOT NULL DEFAULT '',
    "location" VARCHAR(120) NOT NULL DEFAULT '',
    "avatar_url" VARCHAR(512),
    "cover_url" VARCHAR(512),
    "profile_visibility" VARCHAR(20) NOT NULL DEFAULT 'public',
    "allow_messages_from" VARCHAR(20) NOT NULL DEFAULT 'everyone',
    "notify_likes" BOOLEAN NOT NULL DEFAULT true,
    "notify_comments" BOOLEAN NOT NULL DEFAULT true,
    "notify_followers" BOOLEAN NOT NULL DEFAULT true,
    "notify_messages" BOOLEAN NOT NULL DEFAULT true,
    "notify_challenges" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follows" (
    "id" SERIAL NOT NULL,
    "follower_id" INTEGER NOT NULL,
    "following_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocked_users" (
    "id" SERIAL NOT NULL,
    "blocker_id" INTEGER NOT NULL,
    "blocked_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocked_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "icon" VARCHAR(64) NOT NULL DEFAULT 'sparkles',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hobbies" (
    "id" SERIAL NOT NULL,
    "category_id" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "cover_url" VARCHAR(512),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hobbies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_hobbies" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "hobby_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_hobbies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "communities" (
    "id" SERIAL NOT NULL,
    "hobby_id" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "cover_url" VARCHAR(512),
    "rules" TEXT NOT NULL DEFAULT '',
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "created_by" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "communities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_members" (
    "id" SERIAL NOT NULL,
    "community_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_moderators" (
    "id" SERIAL NOT NULL,
    "community_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_moderators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "posts" (
    "id" SERIAL NOT NULL,
    "author_id" INTEGER NOT NULL,
    "hobby_id" INTEGER,
    "community_id" INTEGER,
    "title" VARCHAR(200),
    "body" TEXT NOT NULL,
    "post_type" VARCHAR(24) NOT NULL DEFAULT 'post',
    "visibility" VARCHAR(24) NOT NULL DEFAULT 'public',
    "tags" JSONB NOT NULL DEFAULT '[]',
    "is_removed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "post_media" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "provider" VARCHAR(24) NOT NULL DEFAULT 'local',
    "public_id" VARCHAR(255),
    "media_type" VARCHAR(16) NOT NULL,
    "url" VARCHAR(512) NOT NULL,
    "mime_type" VARCHAR(128) NOT NULL,
    "format" VARCHAR(32),
    "file_size" INTEGER NOT NULL DEFAULT 0,
    "width" INTEGER,
    "height" INTEGER,
    "duration" DOUBLE PRECISION,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comments" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "author_id" INTEGER NOT NULL,
    "parent_id" INTEGER,
    "body" TEXT NOT NULL,
    "is_removed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reactions" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "reaction_type" VARCHAR(24) NOT NULL DEFAULT 'like',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_journeys" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "hobby_space_id" INTEGER,
    "hobby_id" INTEGER,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "status" VARCHAR(20) NOT NULL DEFAULT 'active',
    "visibility" VARCHAR(20) NOT NULL DEFAULT 'public',
    "start_date" DATE,
    "target_date" DATE,
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "learning_journeys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_goals" (
    "id" SERIAL NOT NULL,
    "journey_id" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "is_achieved" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "milestones" (
    "id" SERIAL NOT NULL,
    "journey_id" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "completed_at" TIMESTAMPTZ(6),
    "evidence_url" VARCHAR(512),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_notes" (
    "id" SERIAL NOT NULL,
    "journey_id" INTEGER NOT NULL,
    "milestone_id" INTEGER,
    "content" TEXT NOT NULL,
    "image_url" VARCHAR(512),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenges" (
    "id" SERIAL NOT NULL,
    "hobby_id" INTEGER NOT NULL,
    "community_id" INTEGER,
    "created_by" INTEGER,
    "title" VARCHAR(180) NOT NULL,
    "slug" VARCHAR(180) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "cover_url" VARCHAR(512),
    "how_it_works" JSONB NOT NULL DEFAULT '[]',
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge_participants" (
    "id" SERIAL NOT NULL,
    "challenge_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'joined',
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "challenge_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge_submissions" (
    "id" SERIAL NOT NULL,
    "challenge_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "notes" TEXT NOT NULL,
    "media_url" VARCHAR(512),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenge_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resources" (
    "id" SERIAL NOT NULL,
    "author_id" INTEGER NOT NULL,
    "hobby_id" INTEGER NOT NULL,
    "community_id" INTEGER,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "resource_type" VARCHAR(32) NOT NULL DEFAULT 'article',
    "external_url" VARCHAR(512) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" SERIAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_members" (
    "id" SERIAL NOT NULL,
    "conversation_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "last_read_at" TIMESTAMPTZ(6),

    CONSTRAINT "conversation_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" SERIAL NOT NULL,
    "conversation_id" INTEGER NOT NULL,
    "sender_id" INTEGER NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "attachment_url" VARCHAR(512),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" SERIAL NOT NULL,
    "recipient_id" INTEGER NOT NULL,
    "actor_id" INTEGER,
    "notification_type" VARCHAR(40) NOT NULL,
    "entity_type" VARCHAR(40),
    "entity_id" INTEGER,
    "summary" VARCHAR(300) NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_posts" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "post_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_resources" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "resource_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_challenges" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "challenge_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" SERIAL NOT NULL,
    "reporter_id" INTEGER NOT NULL,
    "target_type" VARCHAR(24) NOT NULL,
    "target_id" INTEGER NOT NULL,
    "community_id" INTEGER,
    "reason" VARCHAR(120) NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "status" VARCHAR(24) NOT NULL DEFAULT 'pending',
    "reviewed_by" INTEGER,
    "resolution_note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hobby_spaces" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(140) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "cover_url" VARCHAR(512),
    "icon" VARCHAR(64) NOT NULL DEFAULT 'sparkles',
    "started_at" DATE NOT NULL DEFAULT CURRENT_DATE,
    "visibility" VARCHAR(20) NOT NULL DEFAULT 'private',
    "tags" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "hobby_spaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" SERIAL NOT NULL,
    "hobby_space_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "cover_url" VARCHAR(512),
    "status" VARCHAR(20) NOT NULL DEFAULT 'active',
    "visibility" VARCHAR(20) NOT NULL DEFAULT 'private',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_tags" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "slug" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_tags" (
    "id" SERIAL NOT NULL,
    "record_id" INTEGER NOT NULL,
    "tag_id" INTEGER NOT NULL,

    CONSTRAINT "record_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hobby_records" (
    "id" SERIAL NOT NULL,
    "hobby_space_id" INTEGER NOT NULL,
    "project_id" INTEGER,
    "user_id" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "record_type" VARCHAR(40),
    "external_link" VARCHAR(512),
    "activity_date" DATE NOT NULL DEFAULT CURRENT_DATE,
    "visibility" VARCHAR(20) NOT NULL DEFAULT 'private',
    "is_removed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "hobby_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_media" (
    "id" SERIAL NOT NULL,
    "record_id" INTEGER NOT NULL,
    "provider" VARCHAR(24) NOT NULL DEFAULT 'local',
    "public_id" VARCHAR(255),
    "media_type" VARCHAR(16) NOT NULL,
    "url" VARCHAR(512) NOT NULL,
    "mime_type" VARCHAR(128) NOT NULL,
    "format" VARCHAR(32),
    "file_size" INTEGER NOT NULL DEFAULT 0,
    "width" INTEGER,
    "height" INTEGER,
    "duration" DOUBLE PRECISION,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "record_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_likes" (
    "id" SERIAL NOT NULL,
    "record_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "record_likes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_comments" (
    "id" SERIAL NOT NULL,
    "record_id" INTEGER NOT NULL,
    "author_id" INTEGER NOT NULL,
    "parent_id" INTEGER,
    "body" TEXT NOT NULL,
    "is_removed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "record_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_records" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "record_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "ix_users_email" ON "users"("email");

-- CreateIndex
CREATE INDEX "ix_users_username" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_user_id_key" ON "user_profiles"("user_id");

-- CreateIndex
CREATE INDEX "ix_follows_follower_id" ON "follows"("follower_id");

-- CreateIndex
CREATE INDEX "ix_follows_following_id" ON "follows"("following_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_follow_pair" ON "follows"("follower_id", "following_id");

-- CreateIndex
CREATE INDEX "ix_blocked_users_blocker_id" ON "blocked_users"("blocker_id");

-- CreateIndex
CREATE INDEX "ix_blocked_users_blocked_id" ON "blocked_users"("blocked_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_block_pair" ON "blocked_users"("blocker_id", "blocked_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE INDEX "ix_categories_slug" ON "categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "hobbies_slug_key" ON "hobbies"("slug");

-- CreateIndex
CREATE INDEX "ix_hobbies_category_id" ON "hobbies"("category_id");

-- CreateIndex
CREATE INDEX "ix_hobbies_slug" ON "hobbies"("slug");

-- CreateIndex
CREATE INDEX "ix_user_hobbies_user_id" ON "user_hobbies"("user_id");

-- CreateIndex
CREATE INDEX "ix_user_hobbies_hobby_id" ON "user_hobbies"("hobby_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_user_hobby" ON "user_hobbies"("user_id", "hobby_id");

-- CreateIndex
CREATE UNIQUE INDEX "communities_slug_key" ON "communities"("slug");

-- CreateIndex
CREATE INDEX "ix_communities_hobby_id" ON "communities"("hobby_id");

-- CreateIndex
CREATE INDEX "ix_communities_slug" ON "communities"("slug");

-- CreateIndex
CREATE INDEX "ix_community_members_community_id" ON "community_members"("community_id");

-- CreateIndex
CREATE INDEX "ix_community_members_user_id" ON "community_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_community_member" ON "community_members"("community_id", "user_id");

-- CreateIndex
CREATE INDEX "ix_community_moderators_community_id" ON "community_moderators"("community_id");

-- CreateIndex
CREATE INDEX "ix_community_moderators_user_id" ON "community_moderators"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_community_moderator" ON "community_moderators"("community_id", "user_id");

-- CreateIndex
CREATE INDEX "ix_posts_author_id" ON "posts"("author_id");

-- CreateIndex
CREATE INDEX "ix_posts_hobby_id" ON "posts"("hobby_id");

-- CreateIndex
CREATE INDEX "ix_posts_community_id" ON "posts"("community_id");

-- CreateIndex
CREATE INDEX "ix_posts_created_at" ON "posts"("created_at");

-- CreateIndex
CREATE INDEX "ix_post_media_post_id" ON "post_media"("post_id");

-- CreateIndex
CREATE INDEX "ix_post_media_public_id" ON "post_media"("public_id");

-- CreateIndex
CREATE INDEX "ix_comments_post_id" ON "comments"("post_id");

-- CreateIndex
CREATE INDEX "ix_comments_author_id" ON "comments"("author_id");

-- CreateIndex
CREATE INDEX "ix_comments_parent_id" ON "comments"("parent_id");

-- CreateIndex
CREATE INDEX "ix_reactions_post_id" ON "reactions"("post_id");

-- CreateIndex
CREATE INDEX "ix_reactions_user_id" ON "reactions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_post_user_reaction" ON "reactions"("post_id", "user_id");

-- CreateIndex
CREATE INDEX "ix_learning_journeys_user_id" ON "learning_journeys"("user_id");

-- CreateIndex
CREATE INDEX "ix_learning_journeys_hobby_space_id" ON "learning_journeys"("hobby_space_id");

-- CreateIndex
CREATE INDEX "ix_learning_journeys_hobby_id" ON "learning_journeys"("hobby_id");

-- CreateIndex
CREATE INDEX "ix_learning_goals_journey_id" ON "learning_goals"("journey_id");

-- CreateIndex
CREATE INDEX "ix_milestones_journey_id" ON "milestones"("journey_id");

-- CreateIndex
CREATE INDEX "ix_learning_notes_journey_id" ON "learning_notes"("journey_id");

-- CreateIndex
CREATE UNIQUE INDEX "challenges_slug_key" ON "challenges"("slug");

-- CreateIndex
CREATE INDEX "ix_challenges_hobby_id" ON "challenges"("hobby_id");

-- CreateIndex
CREATE INDEX "ix_challenges_community_id" ON "challenges"("community_id");

-- CreateIndex
CREATE INDEX "ix_challenges_slug" ON "challenges"("slug");

-- CreateIndex
CREATE INDEX "ix_challenge_participants_challenge_id" ON "challenge_participants"("challenge_id");

-- CreateIndex
CREATE INDEX "ix_challenge_participants_user_id" ON "challenge_participants"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_challenge_participant" ON "challenge_participants"("challenge_id", "user_id");

-- CreateIndex
CREATE INDEX "ix_challenge_submissions_challenge_id" ON "challenge_submissions"("challenge_id");

-- CreateIndex
CREATE INDEX "ix_challenge_submissions_user_id" ON "challenge_submissions"("user_id");

-- CreateIndex
CREATE INDEX "ix_resources_author_id" ON "resources"("author_id");

-- CreateIndex
CREATE INDEX "ix_resources_hobby_id" ON "resources"("hobby_id");

-- CreateIndex
CREATE INDEX "ix_resources_community_id" ON "resources"("community_id");

-- CreateIndex
CREATE INDEX "ix_conversation_members_conversation_id" ON "conversation_members"("conversation_id");

-- CreateIndex
CREATE INDEX "ix_conversation_members_user_id" ON "conversation_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_conversation_member" ON "conversation_members"("conversation_id", "user_id");

-- CreateIndex
CREATE INDEX "ix_messages_conversation_id" ON "messages"("conversation_id");

-- CreateIndex
CREATE INDEX "ix_messages_sender_id" ON "messages"("sender_id");

-- CreateIndex
CREATE INDEX "ix_messages_created_at" ON "messages"("created_at");

-- CreateIndex
CREATE INDEX "ix_notifications_recipient_id" ON "notifications"("recipient_id");

-- CreateIndex
CREATE INDEX "ix_notifications_is_read" ON "notifications"("is_read");

-- CreateIndex
CREATE INDEX "ix_notifications_created_at" ON "notifications"("created_at");

-- CreateIndex
CREATE INDEX "ix_saved_posts_user_id" ON "saved_posts"("user_id");

-- CreateIndex
CREATE INDEX "ix_saved_posts_post_id" ON "saved_posts"("post_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_saved_post" ON "saved_posts"("user_id", "post_id");

-- CreateIndex
CREATE INDEX "ix_saved_resources_user_id" ON "saved_resources"("user_id");

-- CreateIndex
CREATE INDEX "ix_saved_resources_resource_id" ON "saved_resources"("resource_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_saved_resource" ON "saved_resources"("user_id", "resource_id");

-- CreateIndex
CREATE INDEX "ix_saved_challenges_user_id" ON "saved_challenges"("user_id");

-- CreateIndex
CREATE INDEX "ix_saved_challenges_challenge_id" ON "saved_challenges"("challenge_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_saved_challenge" ON "saved_challenges"("user_id", "challenge_id");

-- CreateIndex
CREATE INDEX "ix_reports_status" ON "reports"("status");

-- CreateIndex
CREATE INDEX "ix_hobby_spaces_user_id" ON "hobby_spaces"("user_id");

-- CreateIndex
CREATE INDEX "ix_hobby_spaces_slug" ON "hobby_spaces"("slug");

-- CreateIndex
CREATE INDEX "ix_hobby_spaces_visibility" ON "hobby_spaces"("visibility");

-- CreateIndex
CREATE INDEX "ix_projects_hobby_space_id" ON "projects"("hobby_space_id");

-- CreateIndex
CREATE INDEX "ix_projects_user_id" ON "projects"("user_id");

-- CreateIndex
CREATE INDEX "ix_projects_visibility" ON "projects"("visibility");

-- CreateIndex
CREATE INDEX "ix_custom_tags_user_id" ON "custom_tags"("user_id");

-- CreateIndex
CREATE INDEX "ix_custom_tags_slug" ON "custom_tags"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "uq_user_custom_tag" ON "custom_tags"("user_id", "slug");

-- CreateIndex
CREATE INDEX "ix_record_tags_record_id" ON "record_tags"("record_id");

-- CreateIndex
CREATE INDEX "ix_record_tags_tag_id" ON "record_tags"("tag_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_record_tag_pair" ON "record_tags"("record_id", "tag_id");

-- CreateIndex
CREATE INDEX "ix_hobby_records_hobby_space_id" ON "hobby_records"("hobby_space_id");

-- CreateIndex
CREATE INDEX "ix_hobby_records_project_id" ON "hobby_records"("project_id");

-- CreateIndex
CREATE INDEX "ix_hobby_records_user_id" ON "hobby_records"("user_id");

-- CreateIndex
CREATE INDEX "ix_hobby_records_activity_date" ON "hobby_records"("activity_date");

-- CreateIndex
CREATE INDEX "ix_hobby_records_visibility" ON "hobby_records"("visibility");

-- CreateIndex
CREATE INDEX "ix_hobby_records_created_at" ON "hobby_records"("created_at");

-- CreateIndex
CREATE INDEX "ix_record_media_record_id" ON "record_media"("record_id");

-- CreateIndex
CREATE INDEX "ix_record_media_public_id" ON "record_media"("public_id");

-- CreateIndex
CREATE INDEX "ix_record_likes_record_id" ON "record_likes"("record_id");

-- CreateIndex
CREATE INDEX "ix_record_likes_user_id" ON "record_likes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_record_like_user" ON "record_likes"("record_id", "user_id");

-- CreateIndex
CREATE INDEX "ix_record_comments_record_id" ON "record_comments"("record_id");

-- CreateIndex
CREATE INDEX "ix_record_comments_author_id" ON "record_comments"("author_id");

-- CreateIndex
CREATE INDEX "ix_record_comments_parent_id" ON "record_comments"("parent_id");

-- CreateIndex
CREATE INDEX "ix_saved_records_user_id" ON "saved_records"("user_id");

-- CreateIndex
CREATE INDEX "ix_saved_records_record_id" ON "saved_records"("record_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_saved_record" ON "saved_records"("user_id", "record_id");

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_follower_id_fkey" FOREIGN KEY ("follower_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_following_id_fkey" FOREIGN KEY ("following_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocked_users" ADD CONSTRAINT "blocked_users_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocked_users" ADD CONSTRAINT "blocked_users_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hobbies" ADD CONSTRAINT "hobbies_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_hobbies" ADD CONSTRAINT "user_hobbies_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_hobbies" ADD CONSTRAINT "user_hobbies_hobby_id_fkey" FOREIGN KEY ("hobby_id") REFERENCES "hobbies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "communities" ADD CONSTRAINT "communities_hobby_id_fkey" FOREIGN KEY ("hobby_id") REFERENCES "hobbies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "communities" ADD CONSTRAINT "communities_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_members" ADD CONSTRAINT "community_members_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_members" ADD CONSTRAINT "community_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_moderators" ADD CONSTRAINT "community_moderators_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_moderators" ADD CONSTRAINT "community_moderators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_hobby_id_fkey" FOREIGN KEY ("hobby_id") REFERENCES "hobbies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_journeys" ADD CONSTRAINT "learning_journeys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_journeys" ADD CONSTRAINT "learning_journeys_hobby_space_id_fkey" FOREIGN KEY ("hobby_space_id") REFERENCES "hobby_spaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_journeys" ADD CONSTRAINT "learning_journeys_hobby_id_fkey" FOREIGN KEY ("hobby_id") REFERENCES "hobbies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_goals" ADD CONSTRAINT "learning_goals_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "learning_journeys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "learning_journeys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_notes" ADD CONSTRAINT "learning_notes_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "learning_journeys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_notes" ADD CONSTRAINT "learning_notes_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_hobby_id_fkey" FOREIGN KEY ("hobby_id") REFERENCES "hobbies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_participants" ADD CONSTRAINT "challenge_participants_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_participants" ADD CONSTRAINT "challenge_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_submissions" ADD CONSTRAINT "challenge_submissions_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_submissions" ADD CONSTRAINT "challenge_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_hobby_id_fkey" FOREIGN KEY ("hobby_id") REFERENCES "hobbies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_members" ADD CONSTRAINT "conversation_members_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_members" ADD CONSTRAINT "conversation_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_posts" ADD CONSTRAINT "saved_posts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_posts" ADD CONSTRAINT "saved_posts_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_resources" ADD CONSTRAINT "saved_resources_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_resources" ADD CONSTRAINT "saved_resources_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_challenges" ADD CONSTRAINT "saved_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_challenges" ADD CONSTRAINT "saved_challenges_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hobby_spaces" ADD CONSTRAINT "hobby_spaces_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_hobby_space_id_fkey" FOREIGN KEY ("hobby_space_id") REFERENCES "hobby_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_tags" ADD CONSTRAINT "custom_tags_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_tags" ADD CONSTRAINT "record_tags_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "hobby_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_tags" ADD CONSTRAINT "record_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "custom_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hobby_records" ADD CONSTRAINT "hobby_records_hobby_space_id_fkey" FOREIGN KEY ("hobby_space_id") REFERENCES "hobby_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hobby_records" ADD CONSTRAINT "hobby_records_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hobby_records" ADD CONSTRAINT "hobby_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_media" ADD CONSTRAINT "record_media_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "hobby_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_likes" ADD CONSTRAINT "record_likes_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "hobby_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_likes" ADD CONSTRAINT "record_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_comments" ADD CONSTRAINT "record_comments_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "hobby_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_comments" ADD CONSTRAINT "record_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_comments" ADD CONSTRAINT "record_comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "record_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_records" ADD CONSTRAINT "saved_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_records" ADD CONSTRAINT "saved_records_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "hobby_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
