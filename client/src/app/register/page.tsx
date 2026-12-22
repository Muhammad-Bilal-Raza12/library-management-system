'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiRequest, ApiClientError } from '@/lib/api';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { BookSpineArt } from '@/components/ui/BookSpineArt';
import { PageHeaderSkeleton } from '@/components/ui/Skeleton';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';
import { getGoogleAuthErrorMessage, sanitizeNextPath } from '@/lib/authRedirect';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name (at least 2 characters).').max(120),
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(250).optional(),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

const BORROWING_RULES = [
  { label: 'Loan period', value: '14 days' },
  { label: 'Active loan limit', value: '5 items' },
  { label: 'Renewals allowed', value: '2 per loan' },
  { label: 'Reservation hold window', value: '3 days' },
  { label: 'Overdue fine', value: '$1.00 / day' },
];

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);

  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const oauthError = getGoogleAuthErrorMessage(searchParams.get('error'));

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
      const res = await apiRequest<{
        verificationRequired: boolean;
        email: string;
        resendAvailableAt: string;
        emailSent: boolean;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });

      const params = new URLSearchParams({
        email: res.data.email,
        resendAt: res.data.resendAvailableAt,
        sent: res.data.emailSent ? '1' : '0',
      });
      if (nextPath) params.set('next', nextPath);
      router.push(`/verify-email?${params.toString()}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to complete registration right now.');
      }
    }
  };

  const loginHref = nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';

  return (
    <div className="mx-auto w-full max-w-lg">
      <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
        Get a library card
      </h1>
      <p className="mt-2 text-base text-ink-muted">
        Your membership number is issued right away and stays valid for one year.
      </p>

      <div className="mt-6 space-y-4">
        {(serverError || oauthError) && (
          <Alert tone="error">{serverError ?? oauthError}</Alert>
        )}

        <GoogleAuthButton nextPath={nextPath} />

        <div className="relative flex items-center py-1" aria-hidden="true">
          <div className="flex-1 border-t border-line" />
          <span className="px-3 text-xs font-medium uppercase tracking-wider text-ink-muted">
            or register with email
          </span>
          <div className="flex-1 border-t border-line" />
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 space-y-4">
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
          hint="We will send a 6-digit verification code to this email."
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

      <p className="mt-6 border-t border-line pt-5 text-sm text-ink-muted">
        Already have a library card?{' '}
        <Link href={loginHref} className="font-semibold text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <div className="mx-auto grid max-w-page grid-cols-1 items-stretch gap-8 px-4 py-10 md:px-8 md:py-14 lg:grid-cols-12">
      <div className="flex flex-col justify-between gap-6 lg:col-span-5">
        <BookSpineArt />
        <div className="border-t border-line pt-5">
          <h2 className="font-display text-xl font-bold text-ink">Borrowing rules</h2>
          <dl className="mt-3 divide-y divide-line text-sm">
            {BORROWING_RULES.map((rule) => (
              <div key={rule.label} className="flex items-center justify-between py-2.5">
                <dt className="text-ink-muted">{rule.label}</dt>
                <dd className="font-semibold text-ink num-tabular">{rule.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="flex flex-col justify-center lg:col-span-7 lg:pl-8">
        <Suspense fallback={<PageHeaderSkeleton />}>
          <RegisterFormContent />
        </Suspense>
      </div>
    </div>
  );
}
