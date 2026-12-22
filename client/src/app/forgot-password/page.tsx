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
    <div className="mx-auto max-w-page px-4 py-10 md:px-8 md:py-12">
      <div className="surface-card max-w-md p-6 md:p-8">
        <h1 className="heading-4 text-txt-primary">Reset your password</h1>
        <p className="mt-2 body-6 text-txt-secondary">
          Enter the email address linked to your library card. We will send a single use reset link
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

        <div className="divider-h my-6" />

        <p className="body-6 text-txt-secondary">
          <Link
            href="/login"
            className="body-4 text-txt-info underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
          >
            Return to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
