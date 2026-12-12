import { logger } from '../config/logger.js';

/**
 * #431: an ESTIMATE of Firestore document reads per request, for the busiest
 * endpoints, logged at `debug` so it costs nothing unless LOG_LEVEL=debug is set
 * (planned: one week after the release, to confirm the drop).
 *
 * Handlers call `noteReads(req, n)` with the size of what they read; requests that
 * note nothing are not logged. Production's real total stays the Monitoring metric
 * firestore.googleapis.com/document/read_count; this only says which endpoint.
 */
export function readMeter(req, res, next) {
  req.firestoreReads = 0;
  res.on('finish', () => {
    if (!req.firestoreReads) return;
    logger.debug({
      reads: req.firestoreReads,
      method: req.method,
      route: `${req.baseUrl ?? ''}${req.route?.path ?? ''}`,
      status: res.statusCode,
    }, 'firestore reads (estimate)');
  });
  next();
}

/** Add `n` reads to the request's estimate. Safe without the middleware. */
export function noteReads(req, n) {
  if (req && typeof req.firestoreReads === 'number' && Number.isFinite(n) && n > 0) req.firestoreReads += n;
}
