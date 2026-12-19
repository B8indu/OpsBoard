const { rateLimit } = require('express-rate-limit');

// Limits AI endpoint requests per authenticated user to control cost and abuse.
const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // Runs after auth middleware, so key strictly by authenticated user ID.
  keyGenerator: (req) => req.user._id.toString(),
  message: {
    success: false,
    message: 'Too many AI requests. Please wait a minute and try again.',
  },
});

module.exports = aiRateLimiter;
