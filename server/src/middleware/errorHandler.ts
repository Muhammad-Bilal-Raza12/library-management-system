import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { AppError, sendError } from '../utils/response';
import { env } from '../config/env';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return sendError(
        res,
        409,
        'CONFLICT',
        'A record with the provided unique value already exists.',
      );
    }
    if (err.code === 'P2025') {
      return sendError(res, 404, 'NOT_FOUND', 'The requested record could not be found.');
    }
    if (err.code === 'P2003') {
      return sendError(
        res,
        409,
        'FOREIGN_KEY_CONFLICT',
        'This operation conflicts with related records.',
      );
    }
  }

  if (env.NODE_ENV !== 'test') {
    console.error('[Unhandled API Error]', err);
  }

  // Never return stack traces to clients
  return sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    'An unexpected error occurred. Please try again later.',
  );
}
