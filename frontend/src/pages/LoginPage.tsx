import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { getApiError } from '../services/api';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    try {
      const user = await login(identifier, password);
      navigate(user.onboarding_completed ? '/home' : '/onboarding');
    } catch (err) {
      setErrorMsg(getApiError(err, 'Unable to sign in.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-7">
        <Card className="grid overflow-hidden md:grid-cols-2">
          <div className="relative hidden min-h-[420px] md:block">
            <img
              src="https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=800&q=80"
              alt="Botanical sketchbook"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-x-4 bottom-4 rounded-[14px] bg-night/90 p-4 text-blossom">
              <p className="font-editorial text-xl italic">
                &ldquo;Good things take practice.&rdquo;
              </p>
              <p className="mt-1 text-xs text-decant">
                Welcome back to your creative circles.
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <h1 className="font-editorial text-3xl font-medium tracking-[-0.03em] text-ink">
              Sign in
            </h1>
            <p className="mt-1 text-sm text-muted">
              Continue your hobbies and learning journeys.
            </p>

            {errorMsg && (
              <div className="mt-4 rounded-xl border border-moon bg-wash px-3.5 py-2.5 text-xs font-bold text-ink">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">
                  Email or username
                </label>
                <Input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="maya@hobbyroom.app"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">Password</label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <Link to="/forgot-password" className="font-bold text-muted hover:text-ink">
                  Forgot password?
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier('maya@hobbyroom.app');
                    setPassword('Hobbyroom123!');
                  }}
                  className="cursor-pointer font-bold text-ink hover:underline"
                >
                  Fill demo account
                </button>
              </div>

              <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                {submitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-muted">
              New to Hobbyroom?{' '}
              <Link to="/register" className="font-bold text-ink hover:underline">
                Create account
              </Link>
            </p>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}
