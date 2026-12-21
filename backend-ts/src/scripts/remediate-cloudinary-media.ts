import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { v2 as cloudinary } from 'cloudinary';
import { PrismaClient } from '@prisma/client';
import { loadConfig } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { parseCloudinaryUrl } from '../services/storage.js';

export type AssetClassification =
  | 'private_record'
  | 'private_space'
  | 'private_project'
  | 'private_post'
  | 'private_message'
  | 'private_journey'
  | 'followers_only'
  | 'community_only'
  | 'public'
  | 'unclassified';

export interface RemediationItem {
  kind: 'record_media' | 'space_cover' | 'project_cover';
  id: number;
  publicId: string;
  resourceType: 'image' | 'video';
  currentUrl: string;
  targetUrl: string;
  classification: AssetClassification;
}

export interface FieldInventoryStats {
  location: string;
  totalRows: number;
  nonNullUrls: number;
  cloudinaryUpload: number;
  cloudinaryAuthenticated: number;
  cloudinaryPrivate: number;
  localStorage: number;
  externalOrOther: number;
  unsupportedCloudinary: number;
}

export interface FullMediaInventory {
  fields: FieldInventoryStats[];
  byClassification: Record<AssetClassification, number>;
  uniqueCloudinaryAssets: number;
  alreadyAuthenticatedAssets: number;
  publiclyDeliveredAssets: number;
  restrictedNeedsAuthAssets: number;
  unclassifiedAssets: number;
}

export function classifyAsset(input: {
  profileVisibility?: string | null;
  spaceVisibility?: string | null;
  projectVisibility?: string | null;
  recordVisibility?: string | null;
  postVisibility?: string | null;
  journeyVisibility?: string | null;
  isDirectMessage?: boolean;
  isCatalog?: boolean;
  isChallengeSubmission?: boolean;
}): AssetClassification {
  if (input.isCatalog) return 'public';
  if (input.isDirectMessage) return 'private_message';
  if (input.profileVisibility === 'private') return 'private_space';
  if (input.spaceVisibility === 'private') return 'private_space';
  if (input.projectVisibility === 'private') return 'private_project';
  if (input.recordVisibility === 'private') return 'private_record';
  if (input.postVisibility === 'private') return 'private_post';
  if (input.journeyVisibility === 'private') return 'private_journey';
  if (
    input.profileVisibility === 'followers' ||
    input.spaceVisibility === 'followers' ||
    input.projectVisibility === 'followers' ||
    input.recordVisibility === 'followers' ||
    input.postVisibility === 'followers'
  ) {
    return 'followers_only';
  }
  if (input.postVisibility === 'community') return 'community_only';
  if (input.isChallengeSubmission) {
    // Challenge submissions do not have an independent visibility column;
    // visibility is inferred from profileVisibility when available.
    return input.profileVisibility ? 'public' : 'unclassified';
  }
  return 'public';
}

function toAuthenticatedUrl(rawUrl: string): string | null {
  const parsed = parseCloudinaryUrl(rawUrl);
  if (!parsed || parsed.deliveryType !== 'upload') return null;
  const suffix = parsed.format ? `.${parsed.format}` : '';
  return `https://res.cloudinary.com/${parsed.cloudName}/${parsed.resourceType}/authenticated/${parsed.publicId}${suffix}`;
}

function inspectUrl(
  rawUrl: string | null | undefined,
  stats: FieldInventoryStats,
): {
  kind: 'none' | 'cloudinary_upload' | 'cloudinary_authenticated' | 'cloudinary_private' | 'local' | 'unsupported_cloudinary' | 'external';
  assetKey?: string;
} {
  if (!rawUrl || !rawUrl.trim()) return { kind: 'none' };
  stats.nonNullUrls += 1;

  if (rawUrl.startsWith('/uploads/') || rawUrl.includes('/uploads/')) {
    stats.localStorage += 1;
    return { kind: 'local' };
  }

  const parsed = parseCloudinaryUrl(rawUrl);
  if (parsed) {
    const assetKey = `${parsed.resourceType}:${parsed.publicId}`;
    if (parsed.deliveryType === 'authenticated') {
      stats.cloudinaryAuthenticated += 1;
      return { kind: 'cloudinary_authenticated', assetKey };
    }
    stats.cloudinaryUpload += 1;
    return { kind: 'cloudinary_upload', assetKey };
  }

  // Detect private delivery, raw resources, custom Cloudinary CNAMEs, or malformed Cloudinary URLs
  const lower = rawUrl.toLowerCase();
  if (lower.includes('cloudinary.com') || /\/(image|video|raw)\/(upload|authenticated|private)\//.test(lower)) {
    if (lower.includes('/private/')) {
      stats.cloudinaryPrivate += 1;
      return { kind: 'cloudinary_private' };
    }
    stats.unsupportedCloudinary += 1;
    return { kind: 'unsupported_cloudinary' };
  }

  stats.externalOrOther += 1;
  return { kind: 'external' };
}

function makeFieldStats(location: string, totalRows: number): FieldInventoryStats {
  return {
    location,
    totalRows,
    nonNullUrls: 0,
    cloudinaryUpload: 0,
    cloudinaryAuthenticated: 0,
    cloudinaryPrivate: 0,
    localStorage: 0,
    externalOrOther: 0,
    unsupportedCloudinary: 0,
  };
}

export async function auditAllMediaLocations(prisma: PrismaClient): Promise<FullMediaInventory> {
  const [
    recordMediaRows,
    spaces,
    projects,
    postMediaRows,
    messages,
    milestones,
    learningNotes,
    profiles,
    submissions,
    hobbies,
    communities,
    challenges,
  ] = await Promise.all([
    prisma.recordMedia.findMany({
      include: {
        record: {
          select: {
            visibility: true,
            hobbySpace: { select: { visibility: true } },
            project: { select: { visibility: true } },
            owner: { select: { profile: { select: { profileVisibility: true } } } },
          },
        },
      },
    }),
    prisma.hobbySpace.findMany({
      include: { owner: { select: { profile: { select: { profileVisibility: true } } } } },
    }),
    prisma.project.findMany({
      include: {
        hobbySpace: { select: { visibility: true } },
        owner: { select: { profile: { select: { profileVisibility: true } } } },
      },
    }),
    prisma.postMedia.findMany({
      include: {
        post: {
          select: {
            visibility: true,
            author: { select: { profile: { select: { profileVisibility: true } } } },
          },
        },
      },
    }),
    prisma.message.findMany({ select: { id: true, attachmentUrl: true } }),
    prisma.milestone.findMany({
      include: {
        journey: {
          select: {
            visibility: true,
            user: { select: { profile: { select: { profileVisibility: true } } } },
          },
        },
      },
    }),
    prisma.learningNote.findMany({
      include: {
        journey: {
          select: {
            visibility: true,
            user: { select: { profile: { select: { profileVisibility: true } } } },
          },
        },
      },
    }),
    prisma.userProfile.findMany({ select: { id: true, avatarUrl: true, coverUrl: true, profileVisibility: true } }),
    prisma.challengeSubmission.findMany({
      include: { user: { select: { profile: { select: { profileVisibility: true } } } } },
    }),
    prisma.hobby.findMany({ select: { id: true, coverUrl: true } }),
    prisma.community.findMany({ select: { id: true, coverUrl: true } }),
    prisma.challenge.findMany({ select: { id: true, coverUrl: true } }),
  ]);

  const byClassification: Record<AssetClassification, number> = {
    private_record: 0,
    private_space: 0,
    private_project: 0,
    private_post: 0,
    private_message: 0,
    private_journey: 0,
    followers_only: 0,
    community_only: 0,
    public: 0,
    unclassified: 0,
  };

  const uniqueAssets = new Map<string, { state: 'authenticated' | 'public' | 'restricted' | 'unclassified' }>();

  const track = (
    inspected: ReturnType<typeof inspectUrl>,
    classification: AssetClassification,
  ) => {
    if (inspected.kind === 'none') return;
    byClassification[classification] += 1;

    if (!inspected.assetKey) {
      if (inspected.kind === 'unsupported_cloudinary') {
        byClassification.unclassified += 1;
      }
      return;
    }

    let state: 'authenticated' | 'public' | 'restricted' | 'unclassified' = 'public';
    if (inspected.kind === 'cloudinary_authenticated' || inspected.kind === 'cloudinary_private') {
      state = 'authenticated';
    } else if (classification === 'unclassified') {
      state = 'unclassified';
    } else if (classification !== 'public') {
      state = 'restricted';
    }

    const existing = uniqueAssets.get(inspected.assetKey);
    if (!existing || state === 'restricted') {
      uniqueAssets.set(inspected.assetKey, { state });
    }
  };

  const sRecordMedia = makeFieldStats('RecordMedia.url', recordMediaRows.length);
  for (const m of recordMediaRows) {
    track(
      inspectUrl(m.url, sRecordMedia),
      classifyAsset({
        profileVisibility: m.record.owner.profile?.profileVisibility,
        spaceVisibility: m.record.hobbySpace.visibility,
        projectVisibility: m.record.project?.visibility,
        recordVisibility: m.record.visibility,
      }),
    );
  }

  const sSpaceCover = makeFieldStats('HobbySpace.coverUrl', spaces.length);
  for (const s of spaces) {
    track(
      inspectUrl(s.coverUrl, sSpaceCover),
      classifyAsset({
        profileVisibility: s.owner.profile?.profileVisibility,
        spaceVisibility: s.visibility,
      }),
    );
  }

  const sProjectCover = makeFieldStats('Project.coverUrl', projects.length);
  for (const p of projects) {
    track(
      inspectUrl(p.coverUrl, sProjectCover),
      classifyAsset({
        profileVisibility: p.owner.profile?.profileVisibility,
        spaceVisibility: p.hobbySpace.visibility,
        projectVisibility: p.visibility,
      }),
    );
  }

  const sPostMedia = makeFieldStats('PostMedia.url', postMediaRows.length);
  for (const pm of postMediaRows) {
    track(
      inspectUrl(pm.url, sPostMedia),
      classifyAsset({
        profileVisibility: pm.post.author.profile?.profileVisibility,
        postVisibility: pm.post.visibility,
      }),
    );
  }

  const sMessages = makeFieldStats('Message.attachmentUrl', messages.length);
  for (const msg of messages) {
    track(inspectUrl(msg.attachmentUrl, sMessages), classifyAsset({ isDirectMessage: true }));
  }

  const sMilestones = makeFieldStats('Milestone.evidenceUrl', milestones.length);
  for (const ms of milestones) {
    track(
      inspectUrl(ms.evidenceUrl, sMilestones),
      classifyAsset({
        profileVisibility: ms.journey.user.profile?.profileVisibility,
        journeyVisibility: ms.journey.visibility,
      }),
    );
  }

  const sLearningNotes = makeFieldStats('LearningNote.imageUrl', learningNotes.length);
  for (const ln of learningNotes) {
    track(
      inspectUrl(ln.imageUrl, sLearningNotes),
      classifyAsset({
        profileVisibility: ln.journey.user.profile?.profileVisibility,
        journeyVisibility: ln.journey.visibility,
      }),
    );
  }

  const sProfileAvatar = makeFieldStats('UserProfile.avatarUrl', profiles.length);
  const sProfileCover = makeFieldStats('UserProfile.coverUrl', profiles.length);
  for (const prof of profiles) {
    const cls = classifyAsset({ profileVisibility: prof.profileVisibility });
    track(inspectUrl(prof.avatarUrl, sProfileAvatar), cls);
    track(inspectUrl(prof.coverUrl, sProfileCover), cls);
  }

  const sSubmissions = makeFieldStats('ChallengeSubmission.mediaUrl', submissions.length);
  for (const sub of submissions) {
    track(
      inspectUrl(sub.mediaUrl, sSubmissions),
      classifyAsset({
        profileVisibility: sub.user.profile?.profileVisibility,
        isChallengeSubmission: true,
      }),
    );
  }

  const sHobbies = makeFieldStats('Hobby.coverUrl', hobbies.length);
  for (const h of hobbies) {
    track(inspectUrl(h.coverUrl, sHobbies), classifyAsset({ isCatalog: true }));
  }

  const sCommunities = makeFieldStats('Community.coverUrl', communities.length);
  for (const c of communities) {
    track(inspectUrl(c.coverUrl, sCommunities), classifyAsset({ isCatalog: true }));
  }

  const sChallenges = makeFieldStats('Challenge.coverUrl', challenges.length);
  for (const ch of challenges) {
    track(inspectUrl(ch.coverUrl, sChallenges), classifyAsset({ isCatalog: true }));
  }

  let alreadyAuthenticatedAssets = 0;
  let publiclyDeliveredAssets = 0;
  let restrictedNeedsAuthAssets = 0;
  let unclassifiedAssets = 0;

  for (const v of uniqueAssets.values()) {
    if (v.state === 'authenticated') alreadyAuthenticatedAssets += 1;
    else if (v.state === 'restricted') restrictedNeedsAuthAssets += 1;
    else if (v.state === 'unclassified') unclassifiedAssets += 1;
    else publiclyDeliveredAssets += 1;
  }

  return {
    fields: [
      sRecordMedia,
      sSpaceCover,
      sProjectCover,
      sPostMedia,
      sMessages,
      sMilestones,
      sLearningNotes,
      sProfileAvatar,
      sProfileCover,
      sSubmissions,
      sHobbies,
      sCommunities,
      sChallenges,
    ],
    byClassification,
    uniqueCloudinaryAssets: uniqueAssets.size,
    alreadyAuthenticatedAssets,
    publiclyDeliveredAssets,
    restrictedNeedsAuthAssets,
    unclassifiedAssets,
  };
}

export async function auditLegacyCloudinaryAssets(prisma: PrismaClient): Promise<{
  totalLegacy: number;
  byClassification: Record<AssetClassification, number>;
  toRemediate: RemediationItem[];
}> {
  const [mediaRows, spaces, projects] = await Promise.all([
    prisma.recordMedia.findMany({
      where: { provider: 'cloudinary', url: { contains: '/upload/' } },
      include: {
        record: {
          select: {
            visibility: true,
            hobbySpace: { select: { visibility: true } },
            project: { select: { visibility: true } },
            owner: { select: { profile: { select: { profileVisibility: true } } } },
          },
        },
      },
    }),
    prisma.hobbySpace.findMany({
      where: { coverUrl: { contains: '/upload/' } },
      include: { owner: { select: { profile: { select: { profileVisibility: true } } } } },
    }),
    prisma.project.findMany({
      where: { coverUrl: { contains: '/upload/' } },
      include: {
        hobbySpace: { select: { visibility: true } },
        owner: { select: { profile: { select: { profileVisibility: true } } } },
      },
    }),
  ]);

  const byClassification: Record<AssetClassification, number> = {
    private_record: 0,
    private_space: 0,
    private_project: 0,
    private_post: 0,
    private_message: 0,
    private_journey: 0,
    followers_only: 0,
    community_only: 0,
    public: 0,
    unclassified: 0,
  };
  const toRemediate: RemediationItem[] = [];

  for (const m of mediaRows) {
    const parsed = parseCloudinaryUrl(m.url);
    const targetUrl = toAuthenticatedUrl(m.url);
    if (!parsed || !targetUrl) continue;
    const classification = classifyAsset({
      profileVisibility: m.record.owner.profile?.profileVisibility,
      spaceVisibility: m.record.hobbySpace.visibility,
      projectVisibility: m.record.project?.visibility,
      recordVisibility: m.record.visibility,
    });
    byClassification[classification] += 1;
    if (classification !== 'public') {
      toRemediate.push({
        kind: 'record_media',
        id: m.id,
        publicId: m.publicId || parsed.publicId,
        resourceType: parsed.resourceType,
        currentUrl: m.url,
        targetUrl,
        classification,
      });
    }
  }

  for (const s of spaces) {
    if (!s.coverUrl) continue;
    const parsed = parseCloudinaryUrl(s.coverUrl);
    const targetUrl = toAuthenticatedUrl(s.coverUrl);
    if (!parsed || !targetUrl) continue;
    const classification = classifyAsset({
      profileVisibility: s.owner.profile?.profileVisibility,
      spaceVisibility: s.visibility,
    });
    byClassification[classification] += 1;
    if (classification !== 'public') {
      toRemediate.push({
        kind: 'space_cover',
        id: s.id,
        publicId: parsed.publicId,
        resourceType: parsed.resourceType,
        currentUrl: s.coverUrl,
        targetUrl,
        classification,
      });
    }
  }

  for (const p of projects) {
    if (!p.coverUrl) continue;
    const parsed = parseCloudinaryUrl(p.coverUrl);
    const targetUrl = toAuthenticatedUrl(p.coverUrl);
    if (!parsed || !targetUrl) continue;
    const classification = classifyAsset({
      profileVisibility: p.owner.profile?.profileVisibility,
      spaceVisibility: p.hobbySpace.visibility,
      projectVisibility: p.visibility,
    });
    byClassification[classification] += 1;
    if (classification !== 'public') {
      toRemediate.push({
        kind: 'project_cover',
        id: p.id,
        publicId: parsed.publicId,
        resourceType: parsed.resourceType,
        currentUrl: p.coverUrl,
        targetUrl,
        classification,
      });
    }
  }

  const totalLegacy = Object.values(byClassification).reduce((a, b) => a + b, 0);
  return { totalLegacy, byClassification, toRemediate };
}

export async function runRemediation(prisma: PrismaClient, apply: boolean) {
  const [audit, fullInventory] = await Promise.all([
    auditLegacyCloudinaryAssets(prisma),
    auditAllMediaLocations(prisma),
  ]);

  logger.info(
    {
      mode: apply ? 'apply' : 'dry-run',
      totalLegacy: audit.totalLegacy,
      remediationCount: audit.toRemediate.length,
      uniqueCloudinaryAssets: fullInventory.uniqueCloudinaryAssets,
      alreadyAuthenticatedAssets: fullInventory.alreadyAuthenticatedAssets,
      publiclyDeliveredAssets: fullInventory.publiclyDeliveredAssets,
      restrictedNeedsAuthAssets: fullInventory.restrictedNeedsAuthAssets,
      unclassifiedAssets: fullInventory.unclassifiedAssets,
      byClassification: fullInventory.byClassification,
      fields: fullInventory.fields,
    },
    'Full Cloudinary & media inventory audit complete',
  );

  if (!apply) {
    return { ...audit, fullInventory, converted: 0, failed: 0 };
  }

  const cfg = loadConfig();
  if (!cfg.cloudinaryCloudName || !cfg.cloudinaryApiKey || !cfg.cloudinaryApiSecret) {
    throw new Error('Cloudinary credentials must be configured to run --apply.');
  }
  cloudinary.config({
    cloud_name: cfg.cloudinaryCloudName,
    api_key: cfg.cloudinaryApiKey,
    api_secret: cfg.cloudinaryApiSecret,
    secure: true,
  });

  let converted = 0;
  let failed = 0;
  const renamedKeys = new Set<string>();

  const renameWithRetry = async (item: RemediationItem) => {
    const key = `${item.resourceType}:${item.publicId}`;
    if (renamedKeys.has(key)) return;

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await cloudinary.uploader.rename(item.publicId, item.publicId, {
          resource_type: item.resourceType,
          type: 'upload',
          to_type: 'authenticated',
          overwrite: true,
          invalidate: true,
        });
        renamedKeys.add(key);
        return;
      } catch (err) {
        const httpCode = (err as { http_code?: number })?.http_code;
        if (httpCode === 404 && typeof cloudinary.api?.resource === 'function') {
          try {
            await cloudinary.api.resource(item.publicId, {
              resource_type: item.resourceType,
              type: 'authenticated',
            });
            renamedKeys.add(key);
            return;
          } catch {
            // Truly missing on both upload and authenticated
          }
        }
        const isTransient = !httpCode || httpCode >= 500 || httpCode === 429;
        if (!isTransient || attempt === maxAttempts) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, attempt * 250));
      }
    }
  };

  for (const item of audit.toRemediate) {
    try {
      await renameWithRetry(item);

      if (item.kind === 'record_media') {
        await prisma.recordMedia.update({
          where: { id: item.id },
          data: { url: item.targetUrl },
        });
      } else if (item.kind === 'space_cover') {
        await prisma.hobbySpace.update({
          where: { id: item.id },
          data: { coverUrl: item.targetUrl },
        });
      } else {
        await prisma.project.update({
          where: { id: item.id },
          data: { coverUrl: item.targetUrl },
        });
      }

      converted += 1;
      logger.info(
        { kind: item.kind, id: item.id, publicId: item.publicId, classification: item.classification },
        'Converted legacy asset to authenticated delivery',
      );
    } catch (err) {
      failed += 1;
      logger.error(
        { kind: item.kind, id: item.id, publicId: item.publicId, errMessage: (err as Error).message },
        'Failed to convert legacy asset',
      );
    }
  }

  return { ...audit, fullInventory, converted, failed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const apply = process.argv.includes('--apply');
  const prisma = new PrismaClient();
  runRemediation(prisma, apply)
    .then(async (result) => {
      const summaryPath = process.env.GITHUB_STEP_SUMMARY;
      if (summaryPath) {
        const lines = [
          `## Cloudinary Legacy Media ${apply ? 'Remediation (--apply)' : 'Audit (--dry-run)'}`,
          '',
          `- **Unique Cloudinary Assets**: ${result.fullInventory.uniqueCloudinaryAssets}`,
          `- **Already Authenticated**: ${result.fullInventory.alreadyAuthenticatedAssets}`,
          `- **Publicly Delivered**: ${result.fullInventory.publiclyDeliveredAssets}`,
          `- **Restricted (Needs Auth)**: ${result.fullInventory.restrictedNeedsAuthAssets}`,
          `- **Unclassified**: ${result.fullInventory.unclassifiedAssets}`,
          '',
        ].join('\n');
        await fs.appendFile(summaryPath, lines, 'utf8');
      }

      await prisma.$disconnect();
      if (result.failed > 0) {
        process.exit(1);
      }
    })
    .catch(async (err) => {
      logger.error({ errMessage: (err as Error).message }, 'Remediation script failed');
      await prisma.$disconnect();
      process.exit(1);
    });
}
