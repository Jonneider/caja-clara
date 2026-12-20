function required(name: string, fallback: string): string {
  const value = process.env[name]
  return value && value.trim() ? value : fallback
}

export const env = {
  port: Number(process.env.PORT ?? 4100),
  host: required('HOST', '127.0.0.1'),
  corsOrigin: required('CORS_ORIGIN', '*'),
  nodeEnv: process.env.NODE_ENV ?? 'development',
}
