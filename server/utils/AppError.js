// Custom error class that attaches an HTTP status code to operational errors.
class AppError extends Error {
  // Creates an AppError with a message and HTTP status code.
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
