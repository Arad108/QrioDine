import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '../constants/error-codes';

export const notFound = (what: string) =>
  new NotFoundException({ code: ErrorCode.NOT_FOUND, message: `${what} not found` });

export const conflict = (message: string, code = ErrorCode.DUPLICATE_ENTRY) =>
  new ConflictException({ code, message });

export const unprocessable = (code: ErrorCode, message: string, details?: unknown[]) =>
  new UnprocessableEntityException({ code, message, ...(details ? { details } : {}) });

export const forbidden = (code: ErrorCode, message: string) =>
  new ForbiddenException({ code, message });

export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
