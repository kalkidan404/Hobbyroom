import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ProgressBar } from '../components/ui/ProgressBar';
import { CommunityCard } from '../components/domain/CommunityCard';
import { api } from '../services/api';
import type { Community } from '../types';

export function LandingPage() {
  const { data: communities = [] } = useQuery<Community[]>({
    queryKey: ['landing-communities'],
    queryFn: async () => (await api.get('/communities?per_page=3')).data.data,
  });

  return (
    <PublicLayout>
      {/* Hero */}
      <section className="mx-auto max-w-[1440px] px-4 py-12 sm:px-7 lg:px-9 lg:py-16">
        <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.19em] text-muted">
              The Creative Community
            </p>
            <h1 className="mt-3 font-editorial text-[clamp(3rem,6vw,5.75rem)] font-medium leading-[0.97] tracking-[-0.035em] text-ink">
              Make things. <br />
              <span className="italic">Grow together.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted">
              A place where people don&apos;t just share what they&apos;re good at, but also
              share what they&apos;re learning, how they&apos;re improving, and find others
              growing alongside them.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/explore">
                <Button variant="primary">Explore hobbies</Button>
              </Link>
              <Link to="/register">
                <Button variant="soft">Join the community</Button>
              </Link>
            </div>
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.15em] text-muted">
              Small steps, shared.
            </p>
          </div>

          {/* 3-photo asymmetric collage */}
          <div className="grid grid-cols-2 gap-3.5">
            <img
              src="https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=700&q=80"
              alt="Watercolor sketchbook"
              className="row-span-2 h-80 w-full rounded-[18px] border border-edge object-cover shadow-[0_2px_3px_#16131f06]"
            />
            <img
              src="https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=600&q=80"
              alt="Pottery wheel"
              className="h-[153px] w-full rounded-[18px] border border-edge object-cover shadow-[0_2px_3px_#16131f06]"
            />
            <img
              src="https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=600&q=80"
              alt="Gardening corner"
              className="h-[153px] w-full rounded-[18px] border border-edge object-cover shadow-[0_2px_3px_#16131f06]"
            />
          </div>
        </div>
      </section>

      {/* Featured Communities */}
      <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-7 lg:px-9">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
              Rooms to wander
            </p>
            <h2 className="mt-1 font-editorial text-3xl font-medium tracking-[-0.035em] text-ink">
              Discover your interests
            </h2>
          </div>
          <Link to="/explore" className="text-sm font-bold text-ink hover:underline">
            Browse all hobbies →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {communities.slice(0, 3).map((comm) => (
            <CommunityCard key={comm.id} community={comm} />
          ))}
        </div>
      </section>

      {/* 4-step Curiosity Strip */}
      <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-7 lg:px-9">
        <h2 className="mb-6 font-editorial text-3xl font-medium tracking-[-0.035em] text-ink">
          Follow your curiosity
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['01', 'Pick your hobbies', 'Choose from 11 creative and practical categories.'],
            ['02', 'Join warm rooms', 'Connect with communities built around steady practice.'],
            ['03', 'Track your journey', 'Break big skills into calm, achievable milestones.'],
            ['04', 'Grow alongside peers', 'Share drafts, ask questions, and celebrate progress.'],
          ].map(([num, title, desc]) => (
            <Card key={num} className="p-5">
              <span className="text-xs font-bold uppercase tracking-[0.15em] text-moon">
                {num}
              </span>
              <h3 className="mt-2 font-editorial text-2xl font-medium tracking-[-0.03em] text-ink">
                {title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Learning Journey Preview */}
      <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-7 lg:px-9">
        <Card className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-2">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
              Learning Journeys
            </p>
            <h2 className="mt-2 font-editorial text-3xl font-medium tracking-[-0.035em] text-ink">
              Watch yourself grow
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Document your practice with real milestones, notes, and progress photos—whether
              you&apos;re learning piano chords or throwing your first ceramic mug.
            </p>
            <div className="mt-5">
              <Link to="/register">
                <Button variant="primary">Start a learning journey</Button>
              </Link>
            </div>
          </div>
          <div className="rounded-[18px] border border-edge bg-wash p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-2xl font-medium text-ink">Learning Piano</h3>
              <span className="text-xs font-bold text-ink">60%</span>
            </div>
            <div className="mt-2.5">
              <ProgressBar value={60} />
            </div>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                ['Understand piano keys & posture', true],
                ['Learn basic notes & treble clef', true],
                ['Practice simple melodies', true],
                ['Learn major & minor triads', false],
              ].map(([label, done]) => (
                <li key={String(label)} className="flex items-center gap-2.5">
                  <span
                    className={`flex size-5 items-center justify-center rounded-full border ${
                      done
                        ? 'border-plum bg-plum text-blossom'
                        : 'border-moon bg-paper text-transparent'
                    }`}
                  >
                    <Check className="size-3" />
                  </span>
                  <span className={done ? 'text-muted line-through' : 'font-medium text-ink'}>
                    {label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </section>
    </PublicLayout>
  );
}
