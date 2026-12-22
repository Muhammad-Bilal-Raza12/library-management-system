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
import { BookSpineArt } from '@/components/ui/BookSpineArt';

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
    <div className="mx-auto grid max-w-page grid-cols-1 items-stretch gap-8 px-4 py-10 md:px-8 md:py-14 lg:grid-cols-12">
      <div className="hidden lg:col-span-6 lg:block">
        <BookSpineArt caption="Alder & Oak Municipal Library" />
      </div>

      <div className="flex flex-col justify-center lg:col-span-6 lg:pl-8">
        <div className="mx-auto w-full max-w-md">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Sign in
          </h1>
          <p className="mt-2 text-base text-ink-muted">
            Access your loans, holds, and library account.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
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
              labelRight={
                <Link
                  href="/forgot-password"
                  className="text-sm font-semibold text-primary hover:underline dark:text-accent"
                >
                  Forgot password?
                </Link>
              }
              error={errors.password?.message}
              {...register('password')}
            />

            <Button type="submit" isLoading={isSubmitting} className="w-full">
              Sign in
            </Button>
          </form>

          <p className="mt-6 border-t border-line pt-5 text-sm text-ink-muted">
            Need a library card?{' '}
            <Link
              href="/register"
              className="font-semibold text-primary hover:underline dark:text-accent"
            >
              Get a library card
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
