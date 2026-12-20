import Fastify, { type FastifyInstance } from 'fastify'
import cors from '@fastify/cors'
import { env } from './env.js'
import { HttpError } from './lib/errors.js'
import { registerDocumentRoutes } from './routes/documents.js'
import { createMemoryStore, type DocumentStore } from './store.js'

export interface BuildOptions {
  logger?: boolean
  corsOrigin?: boolean | string
  store?: DocumentStore
}

export async function buildApp(options: BuildOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 256 * 1024,
  })

  const configured = options.corsOrigin ?? env.corsOrigin
  const origin =
    configured === true || configured === '*'
      ? true
      : configured === false
        ? false
        : configured.split(',').map((value) => value.trim())

  await app.register(cors, { origin })

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details === undefined ? {} : { details: error.details }),
        },
      })
    }
    const candidate = error as { statusCode?: number; message?: string; code?: string }
    const statusCode = candidate.statusCode
    if (statusCode && statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({
        error: {
          code: candidate.code ?? 'BAD_REQUEST',
          message: candidate.message ?? 'Solicitud inválida.',
        },
      })
    }
    request.log.error(error)
    return reply.code(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Error interno del proveedor simulado.',
      },
    })
  })

  app.setNotFoundHandler((request, reply) => {
    return reply.code(404).send({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Ruta no encontrada: ${request.method} ${request.url}`,
      },
    })
  })

  registerDocumentRoutes(app, options.store ?? createMemoryStore())

  return app
}
