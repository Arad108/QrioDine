import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ErrorCode } from '../constants/error-codes';

interface ErrorResponseBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown[];
  };
}

interface HttpResponseLike {
  status(code: number): { send(body: unknown): void };
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<HttpResponseLike>();
    const request = ctx.getRequest<{ url?: string; method?: string }>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: string = ErrorCode.INTERNAL_ERROR;
    let message = 'An unexpected error occurred';
    let details: unknown[] | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const body = exceptionResponse as Record<string, unknown>;
        code = (body.code as string) ?? this.mapStatusToCode(status);
        message = (body.message as string) ?? exception.message;

        if (Array.isArray(body.message)) {
          code = ErrorCode.VALIDATION_ERROR;
          message = 'Validation failed';
          details = body.message.map((msg) =>
            typeof msg === 'string' ? { message: msg } : msg,
          );
        } else if (Array.isArray(body.details)) {
          details = body.details;
        }
      } else {
        message = String(exceptionResponse);
        code = this.mapStatusToCode(status);
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        { err: exception, path: request.url, method: request.method },
        exception.message,
      );
    }

    const body: ErrorResponseBody = {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    };

    void response.status(status).send(body);
  }

  private mapStatusToCode(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return ErrorCode.VALIDATION_ERROR;
      case HttpStatus.UNAUTHORIZED:
        return ErrorCode.TOKEN_INVALID;
      case HttpStatus.FORBIDDEN:
        return ErrorCode.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ErrorCode.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ErrorCode.DUPLICATE_ENTRY;
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return ErrorCode.VALIDATION_ERROR;
      case HttpStatus.TOO_MANY_REQUESTS:
        return ErrorCode.TOO_MANY_REQUESTS;
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return ErrorCode.RESET_TOKEN_INVALID;
      default:
        return ErrorCode.INTERNAL_ERROR;
    }
  }
}
