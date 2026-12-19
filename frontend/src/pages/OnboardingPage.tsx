import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PublicLayout } from '../layouts/PublicLayout';
import { Card } from '../components/ui/Card';
import { ProgressBar } from '../components/ui/ProgressBar';
import { Button } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/Input';
import { Avatar } from '../components/ui/Avatar';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { Category, Community, Hobby, UserSummary } from '../types';

export function OnboardingPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedHobbies, setSelectedHobbies] = useState<number[]>([]);
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [selectedCommunities, setSelectedCommunities] = useState<number[]>([]);
  const [selectedFollows, setSelectedFollows] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data.data,
  });

  const { data: hobbies = [] } = useQuery<Hobby[]>({
    queryKey: ['hobbies'],
    queryFn: async () => (await api.get('/hobbies')).data.data,
  });

  const { data: communities = [] } = useQuery<Community[]>({
    queryKey: ['communities'],
    queryFn: async () => (await api.get('/communities')).data.data,
  });

  const { data: makers = [] } = useQuery<(UserSummary & { hobbies?: { name: string }[] })[]>({
    queryKey: ['onboarding-makers'],
    queryFn: async () => (await api.get('/users?per_page=4')).data.data,
  });

  const toggleId = (list: number[], id: number, setter: (v: number[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const toggleStr = (list: string[], val: string, setter: (v: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      await api.post('/auth/onboarding', {
        hobby_ids: selectedHobbies,
        community_ids: selectedCommunities,
        follow_usernames: selectedFollows,
        bio,
        location,
      });
      await refreshUser();
      navigate('/home');
    } finally {
      setSaving(false);
    }
  };

  const filteredHobbies =
    selectedCategories.length > 0
      ? hobbies.filter((h) => h.category_slug && selectedCategories.includes(h.category_slug))
      : hobbies;

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-7">
        <Card className="p-6 sm:p-8">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.15em] text-muted">
            <span>Step {step} of 7</span>
            <span>{Math.round((step / 7) * 100)}%</span>
          </div>
          <div className="mt-2">
            <ProgressBar value={(step / 7) * 100} />
          </div>

          <div className="mt-6 min-h-[280px]">
            {step === 1 && (
              <div>
                <h1 className="font-editorial text-3xl font-medium tracking-[-0.03em] text-ink">
                  Welcome to Hobbyroom{user ? `, ${user.full_name.split(' ')[0]}` : ''}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Let&apos;s tailor your workspace around what you love making, learning, and
                  exploring.
                </p>
                <img
                  src="https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=900&q=80"
                  alt="Creative workspace"
                  className="mt-5 h-52 w-full rounded-[14px] object-cover"
                />
              </div>
            )}

            {step === 2 && (
              <div>
                <h2 className="font-editorial text-3xl font-medium text-ink">
                  What are you interested in?
                </h2>
                <p className="mt-1 text-sm text-muted">Pick a few categories to start.</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const active = selectedCategories.includes(cat.slug);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          toggleStr(selectedCategories, cat.slug, setSelectedCategories)
                        }
                        className={`min-h-10 cursor-pointer rounded-full border px-4 py-1.5 text-sm font-bold transition-colors ${
                          active
                            ? 'border-plum bg-plum text-blossom'
                            : 'border-edge bg-wash text-ink hover:bg-decant/40'
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <h2 className="font-editorial text-3xl font-medium text-ink">
                  Pick a few hobbies
                </h2>
                <p className="mt-1 text-sm text-muted">Select hobbies you practice or want to try.</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {filteredHobbies.map((h) => {
                    const active = selectedHobbies.includes(h.id);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => toggleId(selectedHobbies, h.id, setSelectedHobbies)}
                        className={`min-h-10 cursor-pointer rounded-full border px-4 py-1.5 text-sm font-bold transition-colors ${
                          active
                            ? 'border-plum bg-plum text-blossom'
                            : 'border-edge bg-wash text-ink hover:bg-decant/40'
                        }`}
                      >
                        {h.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <h2 className="font-editorial text-3xl font-medium text-ink">
                  Make it feel like you
                </h2>
                <div>
                  <label className="mb-1 block text-xs font-bold text-muted">Short bio</label>
                  <Textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="What are you currently learning or tinkering with?"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-muted">
                    Location (optional)
                  </label>
                  <Input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Portland, OR"
                  />
                </div>
              </div>
            )}

            {step === 5 && (
              <div>
                <h2 className="font-editorial text-3xl font-medium text-ink">
                  Find your circles
                </h2>
                <p className="mt-1 text-sm text-muted">Join communities to see posts in your feed.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {communities.slice(0, 6).map((c) => {
                    const joined = selectedCommunities.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-[14px] border border-edge bg-wash p-3.5"
                      >
                        <div>
                          <p className="font-bold text-ink">{c.name}</p>
                          <p className="text-xs text-muted">{c.member_count} members</p>
                        </div>
                        <Button
                          size="sm"
                          variant={joined ? 'soft' : 'outline'}
                          onClick={() =>
                            toggleId(selectedCommunities, c.id, setSelectedCommunities)
                          }
                        >
                          {joined ? 'Joined' : 'Join'}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 6 && (
              <div>
                <h2 className="font-editorial text-3xl font-medium text-ink">
                  Meet a few makers
                </h2>
                <p className="mt-1 text-sm text-muted">Follow people sharing similar interests.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {makers.map((m) => {
                    const following = selectedFollows.includes(m.username);
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-[14px] border border-edge bg-wash p-3.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar src={m.avatar_url} name={m.full_name} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-ink">{m.full_name}</p>
                            <p className="truncate text-xs text-muted">@{m.username}</p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant={following ? 'soft' : 'outline'}
                          onClick={() =>
                            toggleStr(selectedFollows, m.username, setSelectedFollows)
                          }
                        >
                          {following ? 'Following' : 'Follow'}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 7 && (
              <div className="py-4 text-center">
                <h2 className="font-editorial text-3xl font-medium text-ink">
                  You&apos;re ready to explore
                </h2>
                <p className="mt-2 text-sm text-muted">
                  You selected {selectedHobbies.length} hobbies, joined{' '}
                  {selectedCommunities.length} communities, and followed{' '}
                  {selectedFollows.length} makers.
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-edge pt-4">
            <Button
              variant="outline"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              Back
            </Button>
            {step < 7 ? (
              <Button variant="primary" onClick={() => setStep((s) => s + 1)}>
                Continue
              </Button>
            ) : (
              <Button variant="primary" disabled={saving} onClick={handleFinish}>
                {saving ? 'Saving…' : 'Go to my homepage'}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}
