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
    <div className="mx-auto max-w-page px-4 py-12 md:px-8 md:py-16">
      <div className="surface-card mx-auto max-w-md p-6 md:p-8">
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
    </div>
  );
}
