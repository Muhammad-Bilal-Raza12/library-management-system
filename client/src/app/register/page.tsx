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
    <div className="mx-auto max-w-page px-4 py-10 md:px-8 md:py-12">
      <div className="surface-card max-w-lg p-6 md:p-8">
        <h1 className="heading-4 text-txt-primary">Register for a library card</h1>
        <p className="mt-2 body-6 text-txt-secondary">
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

        <div className="divider-h my-6" />

        <p className="body-6 text-txt-secondary">
          Already have a library card?{' '}
          <Link
            href="/login"
            className="body-4 text-txt-info underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
