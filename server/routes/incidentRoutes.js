const express = require('express');
const { body, param, query } = require('express-validator');
const {
  getIncidents,
  getIncidentById,
  createIncident,
  updateIncident,
  deleteIncident,
} = require('../controllers/incidentController');
const { SEVERITIES, INCIDENT_STATUSES } = require('../models/Incident');
const { protect } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();

// All incident routes require a valid JWT.
router.use(protect);

const idParamValidation = [
  param('id').isMongoId().withMessage('Invalid incident ID'),
];

const listIncidentsValidation = [
  query('status')
    .optional({ values: 'falsy' })
    .isIn(INCIDENT_STATUSES)
    .withMessage(`Status must be one of: ${INCIDENT_STATUSES.join(', ')}`),
  query('severity')
    .optional({ values: 'falsy' })
    .isIn(SEVERITIES)
    .withMessage(`Severity must be one of: ${SEVERITIES.join(', ')}`),
  query('service')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 80 })
    .withMessage('Service search cannot exceed 80 characters'),
];

const createIncidentValidation = [
  body('title')
    .isString()
    .withMessage('Title must be a string')
    .trim()
    .notEmpty()
    .withMessage('Title is required')
    .isLength({ max: 120 })
    .withMessage('Title cannot exceed 120 characters'),
  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),
  body('severity')
    .isString()
    .withMessage('Severity must be a string')
    .isIn(SEVERITIES)
    .withMessage(`Severity must be one of: ${SEVERITIES.join(', ')}`),
  body('status')
    .optional()
    .isString()
    .withMessage('Status must be a string')
    .isIn(INCIDENT_STATUSES)
    .withMessage(`Status must be one of: ${INCIDENT_STATUSES.join(', ')}`),
  body('relatedService')
    .isString()
    .withMessage('Related service must be a string')
    .trim()
    .notEmpty()
    .withMessage('Related service is required')
    .isLength({ max: 80 })
    .withMessage('Related service cannot exceed 80 characters'),
  body('createdAt')
    .optional()
    .isISO8601()
    .withMessage('createdAt must be a valid ISO date'),
  body('resolvedAt')
    .optional({ values: 'null' })
    .isISO8601()
    .withMessage('resolvedAt must be a valid ISO date'),
];

const updateIncidentValidation = [
  ...idParamValidation,
  body('title')
    .optional()
    .isString()
    .withMessage('Title must be a string')
    .trim()
    .notEmpty()
    .withMessage('Title cannot be empty')
    .isLength({ max: 120 })
    .withMessage('Title cannot exceed 120 characters'),
  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),
  body('severity')
    .optional()
    .isString()
    .withMessage('Severity must be a string')
    .isIn(SEVERITIES)
    .withMessage(`Severity must be one of: ${SEVERITIES.join(', ')}`),
  body('status')
    .optional()
    .isString()
    .withMessage('Status must be a string')
    .isIn(INCIDENT_STATUSES)
    .withMessage(`Status must be one of: ${INCIDENT_STATUSES.join(', ')}`),
  body('relatedService')
    .optional()
    .isString()
    .withMessage('Related service must be a string')
    .trim()
    .notEmpty()
    .withMessage('Related service cannot be empty')
    .isLength({ max: 80 })
    .withMessage('Related service cannot exceed 80 characters'),
  body('createdAt')
    .optional()
    .isISO8601()
    .withMessage('createdAt must be a valid ISO date'),
  body('resolvedAt')
    .optional({ values: 'null' })
    .isISO8601()
    .withMessage('resolvedAt must be a valid ISO date'),
];

router.get('/', listIncidentsValidation, validateRequest, getIncidents);
router.get('/:id', idParamValidation, validateRequest, getIncidentById);
router.post('/', createIncidentValidation, validateRequest, createIncident);
router.put('/:id', updateIncidentValidation, validateRequest, updateIncident);
router.delete('/:id', idParamValidation, validateRequest, deleteIncident);

module.exports = router;
