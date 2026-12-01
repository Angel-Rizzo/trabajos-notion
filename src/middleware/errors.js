export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function notFound(_req, res) {
  res.status(404).json({ error: 'No encontrado' });
}

// Manejador central: ninguna ruta tira el servidor si algo falla
export function errorHandler(err, _req, res, _next) {
  const status = err instanceof HttpError ? err.status : 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 ? 'Error interno. Probá de nuevo en un momento.' : err.message,
  });
}
