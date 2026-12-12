'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiRequest, ApiClientError } from '@/lib/api';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

const resetSchema = z
  .object({
    newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type ResetValues = z.infer<typeof resetSchema>;

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
  });

  const onSubmit = async (values: ResetValues) => {
    setServerError(null);
    if (!token) {
      setServerError('Reset token is missing from the link. Please request a new reset email.');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword: values.newPassword }),
      });
      setSuccessMessage(res.data.message);
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Unable to reset password. Please try again.',
      );
    }
  };

  return (
    <div className="max-w-md">
      <h1 className="font-serif text-xl font-semibold text-ink-primary">Choose a new password</h1>
      <p className="mt-2 text-sm text-ink-secondary">
        Your one-time reset link will be invalidated immediately once your password is updated.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
        {serverError && <Alert tone="error">{serverError}</Alert>}
        {successMessage && (
          <Alert tone="success">
            {successMessage}{' '}
            <Link href="/login" className="font-semibold underline">
              Sign in now
            </Link>
          </Alert>
        )}

        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          autoFocus
          error={errors.newPassword?.message}
          {...register('newPassword')}
        />

        <Input
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button type="submit" isLoading={isSubmitting} className="w-full">
          Update password
        </Button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
      <Suspense fallback={<p className="text-sm text-ink-muted">Loading reset form...</p>}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
