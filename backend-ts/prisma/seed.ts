import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password.js';

export const CATEGORIES_DATA = [
  {
    name: 'Arts & Crafts',
    slug: 'arts-crafts',
    description: 'Drawing, painting, illustration, pottery, sculpture, and tactile making.',
    icon: 'palette',
    sortOrder: 1,
  },
  {
    name: 'Photography & Film',
    slug: 'photography',
    description: 'Photography, videography, filmmaking, and visual editing.',
    icon: 'camera',
    sortOrder: 2,
  },
  {
    name: 'Music',
    slug: 'music',
    description: 'Singing, instruments, songwriting, music production, and theory.',
    icon: 'music',
    sortOrder: 3,
  },
  {
    name: 'Writing & Literature',
    slug: 'literature',
    description: 'Creative writing, poetry, journaling, blogging, and reading.',
    icon: 'book-open',
    sortOrder: 4,
  },
  {
    name: 'Nature & Gardening',
    slug: 'nature-gardening',
    description: 'Gardening, plant care, birdwatching, hiking, and outdoor observation.',
    icon: 'sprout',
    sortOrder: 5,
  },
  {
    name: 'Cooking & Food',
    slug: 'cooking',
    description: 'Cooking, baking, pastry, fermentation, and food photography.',
    icon: 'utensils',
    sortOrder: 6,
  },
  {
    name: 'Technology',
    slug: 'technology',
    description: 'Programming, creative coding, robotics, electronics, and game development.',
    icon: 'cpu',
    sortOrder: 7,
  },
  {
    name: 'Sports & Fitness',
    slug: 'sports-fitness',
    description: 'Running, swimming, cycling, yoga, climbing, and strength training.',
    icon: 'activity',
    sortOrder: 8,
  },
  {
    name: 'Games & Strategy',
    slug: 'games-strategy',
    description: 'Chess, board games, tabletop RPGs, and puzzle craft.',
    icon: 'puzzle',
    sortOrder: 9,
  },
  {
    name: 'Fashion & Beauty',
    slug: 'fashion-design',
    description: 'Sewing, knitting, crochet, visible mending, makeup, and hairstyling.',
    icon: 'scissors',
    sortOrder: 10,
  },
  {
    name: 'Culture & Languages',
    slug: 'languages-culture',
    description: 'Language learning, cultural studies, and calligraphy.',
    icon: 'globe',
    sortOrder: 11,
  },
] as const;

export const HOBBIES_DATA = [
  // Arts & Crafts
  {
    catSlug: 'arts-crafts',
    name: 'Watercolor',
    slug: 'watercolor',
    description: 'Fluid washes, botanical studies, and travel sketchbooks.',
    coverUrl: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=800&q=80',
  },
  {
    catSlug: 'arts-crafts',
    name: 'Drawing',
    slug: 'drawing',
    description: 'Graphite, charcoal, ink sketching, and figure studies.',
    coverUrl: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=800&q=80',
  },
  {
    catSlug: 'arts-crafts',
    name: 'Painting',
    slug: 'painting',
    description: 'Acrylic, oil, gouache, and color mixing studies.',
    coverUrl: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?w=800&q=80',
  },
  {
    catSlug: 'arts-crafts',
    name: 'Illustration',
    slug: 'illustration',
    description: 'Editorial illustration, character design, and visual storytelling.',
    coverUrl: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=800&q=80',
  },
  {
    catSlug: 'arts-crafts',
    name: 'Pottery',
    slug: 'pottery',
    description: 'Wheel throwing, handbuilding, and glaze chemistry.',
    coverUrl: 'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=800&q=80',
  },
  {
    catSlug: 'arts-crafts',
    name: 'Sculpture & DIY',
    slug: 'sculpture-diy',
    description: 'Clay, woodcarving, paper craft, and tactile making.',
    coverUrl: 'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=800&q=80',
  },

  // Photography & Film
  {
    catSlug: 'photography',
    name: 'Film Photography',
    slug: 'film-photography',
    description: '35mm rolls, darkroom prints, and analog patience.',
    coverUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=80',
  },
  {
    catSlug: 'photography',
    name: 'Digital Photography',
    slug: 'digital-photography',
    description: 'Portraits, street photography, landscapes, and lighting.',
    coverUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=80',
  },
  {
    catSlug: 'photography',
    name: 'Videography',
    slug: 'videography',
    description: 'Framing, motion, and visual documentation.',
    coverUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=80',
  },
  {
    catSlug: 'photography',
    name: 'Filmmaking',
    slug: 'filmmaking',
    description: 'Short films, storyboarding, and directing.',
    coverUrl: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?w=800&q=80',
  },
  {
    catSlug: 'photography',
    name: 'Editing',
    slug: 'photo-video-editing',
    description: 'Color grading, retouching, and post-production.',
    coverUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=80',
  },

  // Music
  {
    catSlug: 'music',
    name: 'Piano',
    slug: 'piano',
    description: 'Scales, voicings, and learning pieces measure by measure.',
    coverUrl: 'https://images.unsplash.com/photo-1520523839897-bd0b52f945a0?w=800&q=80',
  },
  {
    catSlug: 'music',
    name: 'Guitar',
    slug: 'guitar',
    description: 'Acoustic fingerstyle, chords, and electric riffs.',
    coverUrl: 'https://images.unsplash.com/photo-1510915361894-db8b60106cb1?w=800&q=80',
  },
  {
    catSlug: 'music',
    name: 'Singing',
    slug: 'singing',
    description: 'Vocal warmups, breath control, and ear training.',
    coverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&q=80',
  },
  {
    catSlug: 'music',
    name: 'Drums',
    slug: 'drums',
    description: 'Rhythm, rudiments, and groove practice.',
    coverUrl: 'https://images.unsplash.com/photo-1519892300165-cb5542fb47c7?w=800&q=80',
  },
  {
    catSlug: 'music',
    name: 'Music Production',
    slug: 'music-production',
    description: 'Beatmaking, mixing, synthesis, and sound design.',
    coverUrl: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=800&q=80',
  },
  {
    catSlug: 'music',
    name: 'Songwriting',
    slug: 'songwriting',
    description: 'Lyrics, melodies, and arrangement notebooks.',
    coverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&q=80',
  },

  // Writing & Literature
  {
    catSlug: 'literature',
    name: 'Creative Writing',
    slug: 'creative-writing',
    description: 'Short stories, daily pages, and gentle critique.',
    coverUrl: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?w=800&q=80',
  },
  {
    catSlug: 'literature',
    name: 'Poetry',
    slug: 'poetry',
    description: 'Verse, imagery, and chapbook drafts.',
    coverUrl: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?w=800&q=80',
  },
  {
    catSlug: 'literature',
    name: 'Journaling',
    slug: 'journaling',
    description: 'Morning pages, commonplace books, and daily reflections.',
    coverUrl: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?w=800&q=80',
  },
  {
    catSlug: 'literature',
    name: 'Blogging',
    slug: 'blogging',
    description: 'Personal essays, newsletters, and long-form notes.',
    coverUrl: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?w=800&q=80',
  },
  {
    catSlug: 'literature',
    name: 'Reading',
    slug: 'reading',
    description: 'Reading logs, annotations, and book discussions.',
    coverUrl: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&q=80',
  },

  // Nature & Gardening
  {
    catSlug: 'nature-gardening',
    name: 'Gardening',
    slug: 'gardening',
    description: 'Balcony herbs, soil health, and seasonal blooms.',
    coverUrl: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=800&q=80',
  },
  {
    catSlug: 'nature-gardening',
    name: 'Plant Care',
    slug: 'plant-care',
    description: 'Houseplants, propagation, and repotting journals.',
    coverUrl: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=800&q=80',
  },
  {
    catSlug: 'nature-gardening',
    name: 'Birdwatching',
    slug: 'birdwatching',
    description: 'Field notes, sightings, and seasonal migrations.',
    coverUrl: 'https://images.unsplash.com/photo-1444464666168-49d633b86797?w=800&q=80',
  },
  {
    catSlug: 'nature-gardening',
    name: 'Hiking',
    slug: 'hiking',
    description: 'Trail logs, elevation notes, and outdoor exploration.',
    coverUrl: 'https://images.unsplash.com/photo-1551632811-561732d1e306?w=800&q=80',
  },

  // Cooking & Food
  {
    catSlug: 'cooking',
    name: 'Home Cooking',
    slug: 'home-cooking',
    description: 'Weeknight experiments, fermented sauces, and slow Sundays.',
    coverUrl: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=800&q=80',
  },
  {
    catSlug: 'cooking',
    name: 'Baking',
    slug: 'baking',
    description: 'Sourdough starters, crusty loaves, and fermentation notes.',
    coverUrl: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800&q=80',
  },
  {
    catSlug: 'cooking',
    name: 'Pastry',
    slug: 'pastry',
    description: 'Laminated doughs, tarts, and dessert craft.',
    coverUrl: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800&q=80',
  },
  {
    catSlug: 'cooking',
    name: 'Food Photography',
    slug: 'food-photography',
    description: 'Styling, natural light, and plating compositions.',
    coverUrl: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=800&q=80',
  },

  // Technology
  {
    catSlug: 'technology',
    name: 'Creative Coding',
    slug: 'creative-coding',
    description: 'Generative art, shaders, and playful micro-tools.',
    coverUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=800&q=80',
  },
  {
    catSlug: 'technology',
    name: 'Programming',
    slug: 'programming',
    description: 'Side projects, open source, and learning new languages.',
    coverUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=800&q=80',
  },
  {
    catSlug: 'technology',
    name: 'Robotics',
    slug: 'robotics',
    description: 'Autonomous builds, sensors, and motion control.',
    coverUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&q=80',
  },
  {
    catSlug: 'technology',
    name: 'Electronics',
    slug: 'electronics',
    description: 'Microcontrollers, soldering, and mechanical keyboards.',
    coverUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&q=80',
  },
  {
    catSlug: 'technology',
    name: 'Game Development',
    slug: 'game-development',
    description: 'Indie prototypes, pixel art, and game mechanics.',
    coverUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=800&q=80',
  },

  // Sports & Fitness
  {
    catSlug: 'sports-fitness',
    name: 'Bouldering',
    slug: 'bouldering',
    description: 'Movement puzzles, footwork, and climbing logs.',
    coverUrl: 'https://images.unsplash.com/photo-1522163182402-834f871fd851?w=800&q=80',
  },
  {
    catSlug: 'sports-fitness',
    name: 'Running',
    slug: 'running',
    description: 'Easy miles, trail runs, and endurance logs.',
    coverUrl: 'https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?w=800&q=80',
  },
  {
    catSlug: 'sports-fitness',
    name: 'Swimming',
    slug: 'swimming',
    description: 'Lap sessions, technique drills, and open water.',
    coverUrl: 'https://images.unsplash.com/photo-1530549387789-4c1017266635?w=800&q=80',
  },
  {
    catSlug: 'sports-fitness',
    name: 'Cycling',
    slug: 'cycling',
    description: 'Road rides, gravel routes, and bike maintenance.',
    coverUrl: 'https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?w=800&q=80',
  },
  {
    catSlug: 'sports-fitness',
    name: 'Yoga',
    slug: 'yoga',
    description: 'Mindful movement, breathwork, and flexibility.',
    coverUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=800&q=80',
  },
  {
    catSlug: 'sports-fitness',
    name: 'Strength Training',
    slug: 'strength-training',
    description: 'Progressive lifts, form notes, and mobility.',
    coverUrl: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=800&q=80',
  },

  // Games & Strategy
  {
    catSlug: 'games-strategy',
    name: 'Chess',
    slug: 'chess',
    description: 'Endgame studies, openings, and friendly correspondence.',
    coverUrl: 'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?w=800&q=80',
  },
  {
    catSlug: 'games-strategy',
    name: 'Board Games',
    slug: 'board-games',
    description: 'Eurogames, solo campaigns, and game night notes.',
    coverUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=800&q=80',
  },
  {
    catSlug: 'games-strategy',
    name: 'Tabletop RPGs',
    slug: 'tabletop-rpgs',
    description: 'Worldbuilding, campaign logs, and miniature painting.',
    coverUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=800&q=80',
  },
  {
    catSlug: 'games-strategy',
    name: 'Puzzles',
    slug: 'puzzles',
    description: 'Crosswords, mechanical puzzles, and logic games.',
    coverUrl: 'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?w=800&q=80',
  },

  // Fashion & Beauty
  {
    catSlug: 'fashion-design',
    name: 'Visible Mending',
    slug: 'visible-mending',
    description: 'Sashiko stitching, darning, and repairing beloved garments.',
    coverUrl: 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?w=800&q=80',
  },
  {
    catSlug: 'fashion-design',
    name: 'Knitting',
    slug: 'knitting',
    description: 'Cozy textures, colorwork, and mindful stitches.',
    coverUrl: 'https://images.unsplash.com/photo-1584992236310-6edddc08acff?w=800&q=80',
  },
  {
    catSlug: 'fashion-design',
    name: 'Sewing',
    slug: 'sewing',
    description: 'Garment construction, tailoring, and pattern drafting.',
    coverUrl: 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?w=800&q=80',
  },
  {
    catSlug: 'fashion-design',
    name: 'Crochet',
    slug: 'crochet',
    description: 'Amigurumi, blankets, and wearable crochet.',
    coverUrl: 'https://images.unsplash.com/photo-1584992236310-6edddc08acff?w=800&q=80',
  },
  {
    catSlug: 'fashion-design',
    name: 'Makeup',
    slug: 'makeup',
    description: 'Editorial looks, color theory, and skincare rituals.',
    coverUrl: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=800&q=80',
  },
  {
    catSlug: 'fashion-design',
    name: 'Hairstyling',
    slug: 'hairstyling',
    description: 'Braiding, cuts, and natural hair care.',
    coverUrl: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=800&q=80',
  },

  // Culture & Languages
  {
    catSlug: 'languages-culture',
    name: 'Japanese',
    slug: 'japanese',
    description: 'Kana, kanji notebooks, and daily immersion.',
    coverUrl: 'https://images.unsplash.com/photo-1528164344705-47542687000d?w=800&q=80',
  },
  {
    catSlug: 'languages-culture',
    name: 'Language Learning',
    slug: 'language-learning',
    description: 'Vocabulary notebooks, speaking practice, and immersion.',
    coverUrl: 'https://images.unsplash.com/photo-1528164344705-47542687000d?w=800&q=80',
  },
  {
    catSlug: 'languages-culture',
    name: 'Cultural Studies',
    slug: 'cultural-studies',
    description: 'History, folklore, traditions, and museum notes.',
    coverUrl: 'https://images.unsplash.com/photo-1528164344705-47542687000d?w=800&q=80',
  },
  {
    catSlug: 'languages-culture',
    name: 'Calligraphy',
    slug: 'calligraphy',
    description: 'Brush lettering, pointed pen, and typography craft.',
    coverUrl: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?w=800&q=80',
  },
] as const;

export async function seedCatalog(prisma: PrismaClient) {
  const categoryMap = new Map<string, number>();

  for (const cat of CATEGORIES_DATA) {
    const row = await prisma.category.upsert({
      where: { slug: cat.slug },
      create: {
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        icon: cat.icon,
        sortOrder: cat.sortOrder,
      },
      update: {
        name: cat.name,
        description: cat.description,
        icon: cat.icon,
        sortOrder: cat.sortOrder,
      },
    });
    categoryMap.set(cat.slug, row.id);
  }

  const hobbyMap = new Map<string, number>();
  for (const h of HOBBIES_DATA) {
    const categoryId = categoryMap.get(h.catSlug);
    if (!categoryId) continue;

    const row = await prisma.hobby.upsert({
      where: { slug: h.slug },
      create: {
        categoryId,
        name: h.name,
        slug: h.slug,
        description: h.description,
        coverUrl: h.coverUrl,
      },
      update: {
        categoryId,
        name: h.name,
        description: h.description,
        coverUrl: h.coverUrl,
      },
    });
    hobbyMap.set(h.slug, row.id);
  }

  return { categoriesCount: categoryMap.size, hobbiesCount: hobbyMap.size, hobbyMap };
}

export async function seedDemoData(prisma: PrismaClient) {
  const nodeEnv = (process.env.NODE_ENV || 'development').toLowerCase();
  if (nodeEnv === 'production') {
    throw new Error('Refusing to seed demo users/content in production.');
  }

  const { hobbyMap } = await seedCatalog(prisma);

  const existingMaya = await prisma.user.findUnique({ where: { email: 'maya@hobbyroom.app' } });
  if (existingMaya) {
    return;
  }

  const pwHash = await hashPassword('Hobbyroom123!');

  const createDemoUser = async (input: {
    email: string;
    username: string;
    fullName: string;
    role: string;
    bio: string;
    location: string;
    avatarUrl: string;
    coverUrl: string;
    hobbies: string[];
  }) => {
    const user = await prisma.user.create({
      data: {
        email: input.email,
        username: input.username,
        passwordHash: pwHash,
        role: input.role,
        onboardingCompleted: true,
        profile: {
          create: {
            fullName: input.fullName,
            bio: input.bio,
            location: input.location,
            avatarUrl: input.avatarUrl,
            coverUrl: input.coverUrl,
          },
        },
      },
    });

    for (const slug of input.hobbies) {
      const hobbyId = hobbyMap.get(slug);
      if (hobbyId) {
        await prisma.userHobby.create({
          data: { userId: user.id, hobbyId },
        });
      }
    }
    return user;
  };

  const maya = await createDemoUser({
    email: 'maya@hobbyroom.app',
    username: 'mayamakes',
    fullName: 'Maya Chen',
    role: 'user',
    bio: 'Slow Sundays, paint-stained fingers, and too many sketchbooks.',
    location: 'Portland, OR',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&q=80',
    coverUrl: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=1200&q=80',
    hobbies: ['watercolor', 'film-photography', 'gardening'],
  });

  const julian = await createDemoUser({
    email: 'julian@hobbyroom.app',
    username: 'julianfilm',
    fullName: 'Julian Brooks',
    role: 'moderator',
    bio: 'Shooting 35mm on morning walks and learning to throw stoneware.',
    location: 'Seattle, WA',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&q=80',
    coverUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1200&q=80',
    hobbies: ['film-photography', 'pottery'],
  });

  await createDemoUser({
    email: 'elena@hobbyroom.app',
    username: 'elenablooms',
    fullName: 'Elena Rostova',
    role: 'user',
    bio: 'Balcony herb gardener, sourdough baker, and weekend pianist.',
    location: 'Austin, TX',
    avatarUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=300&q=80',
    coverUrl: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=1200&q=80',
    hobbies: ['gardening', 'home-cooking', 'piano'],
  });

  await createDemoUser({
    email: 'admin@hobbyroom.app',
    username: 'hobbyadmin',
    fullName: 'Clara Vance',
    role: 'admin',
    bio: 'Community steward keeping Hobbyroom warm, safe, and curious.',
    location: 'Chicago, IL',
    avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=300&q=80',
    coverUrl: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?w=1200&q=80',
    hobbies: ['creative-writing', 'watercolor'],
  });

  // Seed Maya's public & private Hobby Spaces + Julian's public Hobby Space (matching test fixtures)
  const space1 = await prisma.hobbySpace.create({
    data: {
      userId: maya.id,
      name: 'Watercolour Painting',
      slug: 'watercolour-painting',
      description: 'Botanical studies and pigment mixing.',
      visibility: 'public',
      startedAt: new Date(),
    },
  });

  const space2 = await prisma.hobbySpace.create({
    data: {
      userId: maya.id,
      name: 'Building Mechanical Keyboards',
      slug: 'building-mechanical-keyboards',
      description: 'Private switch lubing and soldering notes.',
      visibility: 'private',
      startedAt: new Date(),
    },
  });

  const space3 = await prisma.hobbySpace.create({
    data: {
      userId: julian.id,
      name: 'Analog 35mm Photography',
      slug: 'analog-35mm-photography',
      description: 'Street rolls and darkroom experiments.',
      visibility: 'public',
      startedAt: new Date(),
    },
  });

  // Seed 4 sample Hobby Records (dev-only)
  await prisma.hobbyRecord.createMany({
    data: [
      {
        hobbySpaceId: space1.id,
        userId: maya.id,
        title: 'First wet-on-wet botanical wash',
        notes: 'Tested Daniel Smith quinacridone gold with French ultramarine.',
        visibility: 'public',
        activityDate: new Date(),
      },
      {
        hobbySpaceId: space1.id,
        userId: maya.id,
        title: 'Cold-press cotton paper comparison',
        notes: '300gsm holds water much better for layered petals.',
        visibility: 'public',
        activityDate: new Date(),
      },
      {
        hobbySpaceId: space2.id,
        userId: maya.id,
        title: 'Lubing tactile switches with Tribosys 3203',
        notes: 'Private build log — took 2 hours for 68 switches.',
        visibility: 'private',
        activityDate: new Date(),
      },
      {
        hobbySpaceId: space3.id,
        userId: julian.id,
        title: 'Morning fog roll on Kodak Tri-X 400',
        notes: 'Shot at box speed, developed in D-76 1:1.',
        visibility: 'public',
        activityDate: new Date(),
      },
    ],
  });

  // Seed starter Community, Challenge, and Resource (dev-only)
  const watercolorId = hobbyMap.get('watercolor');
  if (watercolorId) {
    const comm = await prisma.community.upsert({
      where: { slug: 'botanical-watercolour-circle' },
      create: {
        hobbyId: watercolorId,
        name: 'Botanical Watercolour Circle',
        slug: 'botanical-watercolour-circle',
        description: 'Warm, slow-paced community for botanical studies and colour mixing.',
        isFeatured: true,
        createdBy: maya.id,
      },
      update: {},
    });

    await prisma.challenge.upsert({
      where: { slug: 'thirty-days-of-sketchbook-studies' },
      create: {
        hobbyId: watercolorId,
        communityId: comm.id,
        createdBy: maya.id,
        slug: 'thirty-days-of-sketchbook-studies',
        title: '30 Days of Sketchbook Studies',
        description: 'Ten-minute daily studies from life or window light.',
        startDate: new Date('2026-01-01'),
        endDate: new Date('2027-01-01'),
        isFeatured: true,
      },
      update: {},
    });

    await prisma.resource.create({
      data: {
        authorId: maya.id,
        hobbyId: watercolorId,
        communityId: comm.id,
        title: 'Handprint Guide to Watercolour Pigments',
        description: 'Comprehensive pigment lightfastness and mixing reference.',
        resourceType: 'guide',
        externalUrl: 'https://www.handprint.com/HP/WCL/water.html',
      },
    });
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const isProd = (process.env.NODE_ENV || '').toLowerCase() === 'production';
    const allowDemo = (process.env.ALLOW_DEMO_SEED || '').toLowerCase() === 'true';

    const { categoriesCount, hobbiesCount } = await seedCatalog(prisma);
    console.log(`Seeded catalog: ${categoriesCount} categories, ${hobbiesCount} hobbies.`);

    if (!isProd && allowDemo) {
      await seedDemoData(prisma);
      console.log('Seeded development demo users and sample spaces.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}
