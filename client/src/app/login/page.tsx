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
import { Reveal } from '@/components/ui/Reveal';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS = [
  {
    role: 'Administrator · Tariq Mahmood',
    creds: 'tariq.mahmood@alderoaklibrary.org · AdminPass123!',
  },
  {
    role: 'Librarian · Nadia Farooq',
    creds: 'nadia.farooq@alderoaklibrary.org · LibrarianPass123!',
  },
  {
    role: 'Member (active) · Amina Siddiqui',
    creds: 'amina.siddiqui@example.org · MemberPass123!',
  },
  {
    role: 'Member (overdue or blocked) · Daniel Okafor',
    creds: 'daniel.okafor@example.org · MemberPass123!',
  },
];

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
    <div className="mx-auto max-w-page px-4 py-10 md:px-8 md:py-12">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <div className="surface-card p-6 md:p-8 lg:col-span-6">
          <h1 className="heading-4 text-txt-primary">Sign in to your library account</h1>
          <p className="mt-2 body-6 text-txt-secondary">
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
                className="inline-flex min-h-[44px] items-center body-5 text-txt-info underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              >
                Forgot password?
              </Link>
            </div>

            <Button type="submit" isLoading={isSubmitting} className="w-full">
              Sign in
            </Button>
          </form>

          <div className="divider-h my-6" />

          <p className="body-6 text-txt-secondary">
            Need a library card?{' '}
            <Link
              href="/register"
              className="body-4 text-txt-info underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
            >
              Register as a member
            </Link>
          </p>
        </div>

        <aside className="lg:col-span-5 lg:col-start-8">
          <Reveal>
            <div className="surface-card p-6">
              <h2 className="heading-6 text-txt-primary">Demo accounts (seeded data)</h2>
              <p className="mt-2 body-6 text-txt-secondary">
                Use these credentials when evaluating role specific workflows in local development:
              </p>
              <dl className="mt-4">
                {DEMO_ACCOUNTS.map((acct, idx) => (
                  <React.Fragment key={acct.role}>
                    {idx > 0 && <div className="divider-h" />}
                    <div className="py-3">
                      <dt className="body-5 text-txt-primary">{acct.role}</dt>
                      <dd className="mt-1 break-all data-mono caption-5 text-txt-secondary">
                        {acct.creds}
                      </dd>
                    </div>
                  </React.Fragment>
                ))}
              </dl>
            </div>
          </Reveal>
        </aside>
      </div>
    </div>
  );
}
