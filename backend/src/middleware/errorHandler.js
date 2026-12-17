export function notFound(req, res) {
  res.status(404).json({ message: 'Route not found.' });
}

export function errorHandler(error, req, res, next) {
  console.error(error);
  if (res.headersSent) {
    return next(error);
  }
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: error.message });
  }
  if (error.status === 403) {
    return res.status(403).json({ message: error.message });
  }
  if (error.code === 11000) {
    return res.status(400).json({ message: 'A record with that value already exists.' });
  }
  res.status(500).json({ message: 'An unexpected server error occurred.' });
}
