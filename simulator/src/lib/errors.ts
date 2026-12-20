export class HttpError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export function badRequest(code: string, message: string, details?: unknown): HttpError {
  return new HttpError(400, code, message, details)
}

export function unprocessable(code: string, message: string, details?: unknown): HttpError {
  return new HttpError(422, code, message, details)
}

export function conflict(code: string, message: string, details?: unknown): HttpError {
  return new HttpError(409, code, message, details)
}

export function notFound(code: string, message: string): HttpError {
  return new HttpError(404, code, message)
}
