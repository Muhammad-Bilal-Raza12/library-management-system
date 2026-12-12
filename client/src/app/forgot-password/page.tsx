'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiRequest, ApiClientError } from '@/lib/api';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export default function ForgotPasswordPage() {
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (values: ForgotValues) => {
    setServerError(null);
    setSubmittedMessage(null);
    try {
      const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSubmittedMessage(res.data.message);
    } catch (err) {
      setServerError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to send reset link right now. Please try again.',
      );
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
      <div className="max-w-md">
        <h1 className="font-serif text-xl font-semibold text-ink-primary">Reset your password</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Enter the email address linked to your library card. We will send a one-time reset link
          valid for 1 hour.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
          {serverError && <Alert tone="error">{serverError}</Alert>}
          {submittedMessage && <Alert tone="success">{submittedMessage}</Alert>}

          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            autoFocus
            error={errors.email?.message}
            {...register('email')}
          />

          <Button type="submit" isLoading={isSubmitting} className="w-full">
            Send reset link
          </Button>
        </form>

        <p className="mt-6 text-sm text-ink-secondary">
          <Link
            href="/login"
            className="font-medium text-brand-primary underline-offset-2 hover:underline"
          >
            Return to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
