'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { PageHeaderSkeleton } from '@/components/ui/Skeleton';
import { sanitizeNextPath } from '@/lib/authRedirect';

const verifySchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit numeric code from your email.'),
});

type VerifyFormValues = z.infer<typeof verifySchema>;

function secondsUntil(iso: string | null): number {
  if (!iso) return 0;
  const target = new Date(iso).getTime();
  if (!Number.isFinite(target)) return 0;
  return Math.max(0, Math.ceil((target - Date.now()) / 1000));
}

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refetchUser } = useAuth();

  const initialEmail = searchParams.get('email') ?? '';
  const initialResendAt = searchParams.get('resendAt');
  const sentParam = searchParams.get('sent');
  const reasonParam = searchParams.get('reason');
  const nextPath = sanitizeNextPath(searchParams.get('next'));

  const [serverError, setServerError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(() => {
    if (sentParam === '0') {
      return null;
    }
    if (reasonParam === 'signin') {
      return 'Please verify your email address before signing in. Enter the 6-digit code sent to your inbox.';
    }
    if (initialEmail) {
      return 'We sent a 6-digit verification code to your email. It expires in 10 minutes.';
    }
    return null;
  });
  const [warningMessage, setWarningMessage] = useState<string | null>(
    sentParam === '0'
      ? 'Your account was created, but we could not send the verification email right now. Please tap "Resend code" after the countdown.'
      : null,
  );
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState<number>(() => secondsUntil(initialResendAt));

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<VerifyFormValues>({
    resolver: zodResolver(verifySchema),
    defaultValues: {
      email: initialEmail,
      code: '',
    },
  });

  useEffect(() => {
    if (initialEmail) {
      setValue('email', initialEmail);
    }
  }, [initialEmail, setValue]);

  const onSubmit = async (values: VerifyFormValues) => {
    setServerError(null);
    setWarningMessage(null);
    try {
      const res = await apiRequest<{ user: User }>('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      await refetchUser();
      if (nextPath) {
        router.push(nextPath);
        return;
      }
      const role = res.data.user.role;
      if (role === 'admin') router.push('/admin');
      else if (role === 'librarian') router.push('/desk');
      else router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to verify your email right now. Please try again.');
      }
    }
  };

  const handleResend = async () => {
    const email = getValues('email').trim();
    if (!email) {
      setServerError('Enter your email address before requesting a new code.');
      return;
    }
    setServerError(null);
    setWarningMessage(null);
    setResending(true);
    try {
      const res = await apiRequest<{
        message: string;
        resendAvailableAt: string;
        emailSent?: boolean;
      }>('/auth/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setCooldown(secondsUntil(res.data.resendAvailableAt) || 60);
      if (res.data.emailSent === false) {
        setWarningMessage(res.data.message);
      } else {
        setInfoMessage(res.data.message);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        const resendAt = err.details?.find((d) => d.field === 'resendAvailableAt')?.message;
        if (resendAt) setCooldown(secondsUntil(resendAt));
        setServerError(err.message);
      } else {
        setServerError('Unable to resend verification code right now.');
      }
    } finally {
      setResending(false);
    }
  };

  const loginHref = nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';

  return (
    <div className="mx-auto w-full max-w-md">
      <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
        Verify your email
      </h1>
      <p className="mt-2 text-base text-ink-muted">
        Enter the 6-digit code sent to your email. Each code expires in 10 minutes and allows 5
        attempts.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-5">
        {serverError && <Alert tone="error">{serverError}</Alert>}
        {warningMessage && <Alert tone="warning">{warningMessage}</Alert>}
        {infoMessage && <Alert tone="info">{infoMessage}</Alert>}

        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />

        <Input
          label="6-digit verification code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          autoFocus={Boolean(initialEmail)}
          className="text-center font-mono text-2xl tracking-[0.45em] num-tabular"
          error={errors.code?.message}
          {...register('code', {
            onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
              e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
            },
          })}
        />

        <Button type="submit" isLoading={isSubmitting} className="w-full">
          Verify and continue
        </Button>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm">
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown > 0}
          className="font-semibold text-accent hover:underline disabled:cursor-not-allowed disabled:text-ink-muted disabled:no-underline"
        >
          {resending
            ? 'Sending code…'
            : cooldown > 0
              ? `Resend code in ${cooldown}s`
              : 'Resend code'}
        </button>

        <Link href={loginHref} className="font-semibold text-ink-muted hover:text-ink hover:underline">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="mx-auto grid max-w-page grid-cols-1 items-stretch gap-8 px-4 py-10 md:px-8 md:py-14 lg:grid-cols-12">
      <div className="hidden lg:col-span-6 lg:block">
        <BookSpineArt caption="Check your inbox for your code" />
      </div>

      <div className="flex flex-col justify-center lg:col-span-6 lg:pl-8">
        <Suspense fallback={<PageHeaderSkeleton />}>
          <VerifyEmailContent />
        </Suspense>
      </div>
    </div>
  );
}
