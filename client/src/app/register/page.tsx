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

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name (at least 2 characters).').max(120),
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(250).optional(),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { refetchUser } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      await apiRequest<{ user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      await refetchUser();
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to complete registration right now.');
      }
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
      <div className="max-w-lg">
        <h1 className="font-serif text-xl font-semibold text-ink-primary">
          Register for a library card
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Your membership number is issued immediately and remains valid for one year.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
          {serverError && <Alert tone="error">{serverError}</Alert>}

          <Input
            label="Full name"
            autoComplete="name"
            autoFocus
            error={errors.name?.message}
            {...register('name')}
          />

          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />

          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters."
            error={errors.password?.message}
            {...register('password')}
          />

          <Input
            label="Phone number (optional)"
            type="tel"
            autoComplete="tel"
            error={errors.phone?.message}
            {...register('phone')}
          />

          <Input
            label="Mailing address (optional)"
            autoComplete="street-address"
            error={errors.address?.message}
            {...register('address')}
          />

          <Button type="submit" isLoading={isSubmitting} className="w-full">
            Create member account
          </Button>
        </form>

        <p className="mt-6 text-sm text-ink-secondary">
          Already have a library card?{' '}
          <Link
            href="/login"
            className="font-medium text-brand-primary underline-offset-2 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
