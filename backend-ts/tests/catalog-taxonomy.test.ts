import { describe, expect, it } from 'vitest';
import { CATEGORIES_DATA, HOBBIES_DATA } from '../prisma/seed.js';

describe('Hobby Category & Subcategory Taxonomy', () => {
  it('has unique category slugs and names and preserves all 11 legacy slugs', () => {
    const slugs = CATEGORIES_DATA.map((c) => c.slug);
    const names = CATEGORIES_DATA.map((c) => c.name);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(names).size).toBe(names.length);

    const legacyCategorySlugs = [
      'arts-crafts',
      'photography',
      'music',
      'literature',
      'nature-gardening',
      'cooking',
      'technology',
      'sports-fitness',
      'games-strategy',
      'fashion-design',
      'languages-culture',
    ];
    for (const slug of legacyCategorySlugs) {
      expect(slugs).toContain(slug);
    }
  });

  it('has unique hobby slugs, valid parent categories, and at least 4 hobbies per category', () => {
    const catSlugs = new Set<string>(CATEGORIES_DATA.map((c) => c.slug));
    const hobbySlugs = HOBBIES_DATA.map((h) => h.slug);
    expect(new Set(hobbySlugs).size).toBe(hobbySlugs.length);

    const countByCat = new Map<string, number>();
    for (const h of HOBBIES_DATA) {
      expect(catSlugs.has(h.catSlug)).toBe(true);
      countByCat.set(h.catSlug, (countByCat.get(h.catSlug) ?? 0) + 1);
    }

    for (const cat of CATEGORIES_DATA) {
      expect(countByCat.get(cat.slug) ?? 0).toBeGreaterThanOrEqual(4);
    }

    // Preserve all 13 legacy hobby slugs
    const legacyHobbySlugs = [
      'watercolor',
      'pottery',
      'knitting',
      'film-photography',
      'piano',
      'creative-writing',
      'gardening',
      'home-cooking',
      'creative-coding',
      'bouldering',
      'chess',
      'visible-mending',
      'japanese',
    ];
    for (const slug of legacyHobbySlugs) {
      expect(hobbySlugs).toContain(slug);
    }
  });
});
