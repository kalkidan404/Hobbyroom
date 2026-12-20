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
  | 'followers_only'
  | 'public';

export interface RemediationItem {
  kind: 'record_media' | 'space_cover' | 'project_cover';
  id: number;
  publicId: string;
  resourceType: 'image' | 'video';
  currentUrl: string;
  targetUrl: string;
  classification: AssetClassification;
}

export function classifyAsset(input: {
  profileVisibility?: string | null;
  spaceVisibility: string;
  projectVisibility?: string | null;
  recordVisibility?: string | null;
}): AssetClassification {
  if (input.profileVisibility === 'private') return 'private_space';
  if (input.spaceVisibility === 'private') return 'private_space';
  if (input.projectVisibility === 'private') return 'private_project';
  if (input.recordVisibility === 'private') return 'private_record';
  if (
    input.profileVisibility === 'followers' ||
    input.spaceVisibility === 'followers' ||
    input.projectVisibility === 'followers' ||
    input.recordVisibility === 'followers'
  ) {
    return 'followers_only';
  }
  return 'public';
}

function toAuthenticatedUrl(rawUrl: string): string | null {
  const parsed = parseCloudinaryUrl(rawUrl);
  if (!parsed || parsed.deliveryType !== 'upload') return null;
  const suffix = parsed.format ? `.${parsed.format}` : '';
  return `https://res.cloudinary.com/${parsed.cloudName}/${parsed.resourceType}/authenticated/${parsed.publicId}${suffix}`;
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
    followers_only: 0,
    public: 0,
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
  const audit = await auditLegacyCloudinaryAssets(prisma);
  logger.info(
    {
      mode: apply ? 'apply' : 'dry-run',
      totalLegacy: audit.totalLegacy,
      byClassification: audit.byClassification,
      remediationCount: audit.toRemediate.length,
    },
    'Legacy Cloudinary media audit complete',
  );

  if (!apply) {
    return { ...audit, converted: 0, failed: 0 };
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
        // If already moved to authenticated on Cloudinary (e.g. previous run interrupted before DB update)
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

  return { ...audit, converted, failed };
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
          `| Classification | Count |`,
          `| --- | ---: |`,
          `| Public (preserved) | ${result.byClassification.public} |`,
          `| Private Record | ${result.byClassification.private_record} |`,
          `| Private Hobby Space | ${result.byClassification.private_space} |`,
          `| Private Project | ${result.byClassification.private_project} |`,
          `| Followers-Only | ${result.byClassification.followers_only} |`,
          `| **Total Legacy** | **${result.totalLegacy}** |`,
          '',
          `- **Targeted for remediation**: ${result.toRemediate.length}`,
          ...(apply
            ? [`- **Converted**: ${result.converted}`, `- **Failed**: ${result.failed}`]
            : ['- **Mode**: Dry-run only (no changes applied)']),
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
