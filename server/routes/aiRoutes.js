const express = require('express');
const { body } = require('express-validator');
const { triage, search, insights } = require('../controllers/aiController');
const { protect } = require('../middleware/authMiddleware');
const aiRateLimiter = require('../middleware/aiRateLimit');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();

// All AI endpoints require authentication and per-user rate limiting.
router.use(protect);
router.use(aiRateLimiter);

const triageValidation = [
  body('description')
    .isString()
    .withMessage('Description must be a string')
    .trim()
    .notEmpty()
    .withMessage('Description is required')
    .isLength({ max: 2000 })
    .withMessage('Description cannot exceed 2000 characters'),
];

const searchValidation = [
  body('query')
    .isString()
    .withMessage('Query must be a string')
    .trim()
    .notEmpty()
    .withMessage('Query is required')
    .isLength({ max: 300 })
    .withMessage('Query cannot exceed 300 characters'),
];

router.post('/triage', triageValidation, validateRequest, triage);
router.post('/search', searchValidation, validateRequest, search);
router.post('/insights', insights);

module.exports = router;
