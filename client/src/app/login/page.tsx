'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiRequest, ApiClientError } from '@/lib/api';
import { useAuth } from '@/components/providers';
import { User } from '@/types/auth';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { refetchUser } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const res = await apiRequest<{ user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      await refetchUser();
      const role = res.data.user.role;
      if (role === 'admin') {
        router.push('/admin');
      } else if (role === 'librarian') {
        router.push('/desk');
      } else {
        router.push('/dashboard');
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to reach the library server. Please try again.');
      }
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h1 className="font-serif text-xl font-semibold text-ink-primary">
            Sign in to your library account
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Members can check due dates, renew items, and place holds. Staff accounts open directly
            to the Circulation Desk or Admin panel.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
            {serverError && <Alert tone="error">{serverError}</Alert>}

            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              autoFocus
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              error={errors.password?.message}
              {...register('password')}
            />

            <div className="flex items-center justify-between pt-1">
              <Link
                href="/forgot-password"
                className="text-sm font-medium text-brand-primary underline-offset-2 hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <Button type="submit" isLoading={isSubmitting} className="w-full">
              Sign in
            </Button>
          </form>

          <p className="mt-6 text-sm text-ink-secondary">
            Need a library card?{' '}
            <Link
              href="/register"
              className="font-medium text-brand-primary underline-offset-2 hover:underline"
            >
              Register as a member
            </Link>
          </p>
        </div>

        <aside className="lg:col-span-5 lg:col-start-7">
          <div className="rounded-md border border-border-subtle bg-bg-surface p-5">
            <h2 className="font-serif text-lg font-semibold text-ink-primary">
              Demo Accounts (Seeded Data)
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Use these credentials when evaluating role-based workflows in local development:
            </p>
            <dl className="mt-4 divide-y divide-border-subtle text-sm">
              <div className="py-2.5">
                <dt className="font-medium text-ink-primary">Administrator — Tariq Mahmood</dt>
                <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                  tariq.mahmood@alderoaklibrary.org · AdminPass123!
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="font-medium text-ink-primary">Librarian — Nadia Farooq</dt>
                <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                  nadia.farooq@alderoaklibrary.org · LibrarianPass123!
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="font-medium text-ink-primary">Member (Active) — Amina Siddiqui</dt>
                <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                  amina.siddiqui@example.org · MemberPass123!
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="font-medium text-ink-primary">
                  Member (Overdue / Blocked) — Daniel Okafor
                </dt>
                <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                  daniel.okafor@example.org · MemberPass123!
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
