import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { api } from '../services/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/auth/forgot-password', { email });
    setSent(true);
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-12 sm:px-7">
        <Card className="p-6 sm:p-8">
          <h1 className="font-editorial text-3xl font-medium tracking-[-0.03em] text-ink">
            Reset your password
          </h1>
          <p className="mt-1 text-sm text-muted">
            Enter your email and we&apos;ll prepare a reset link.
          </p>

          {sent ? (
            <div className="mt-6 rounded-xl border border-edge bg-wash p-4 text-sm font-medium text-ink">
              If an account exists for <span className="font-bold">{email}</span>, a password
              reset link has been prepared.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">Email</label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>
              <Button type="submit" variant="primary" className="w-full">
                Send reset link
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm">
            <Link to="/login" className="font-bold text-ink hover:underline">
              ← Back to sign in
            </Link>
          </p>
        </Card>
      </div>
    </PublicLayout>
  );
}
