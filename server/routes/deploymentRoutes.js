const express = require('express');
const { body, param, query } = require('express-validator');
const {
  getDeployments,
  getDeploymentById,
  createDeployment,
  updateDeployment,
  deleteDeployment,
} = require('../controllers/deploymentController');
const { ENVIRONMENTS, DEPLOYMENT_STATUSES } = require('../models/Deployment');
const { protect } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();

// All deployment routes require a valid JWT.
router.use(protect);

const idParamValidation = [
  param('id').isMongoId().withMessage('Invalid deployment ID'),
];

const listDeploymentsValidation = [
  query('environment')
    .optional({ values: 'falsy' })
    .isIn(ENVIRONMENTS)
    .withMessage(`Environment must be one of: ${ENVIRONMENTS.join(', ')}`),
  query('status')
    .optional({ values: 'falsy' })
    .isIn(DEPLOYMENT_STATUSES)
    .withMessage(`Status must be one of: ${DEPLOYMENT_STATUSES.join(', ')}`),
  query('service')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 80 })
    .withMessage('Service search cannot exceed 80 characters'),
];

const createDeploymentValidation = [
  body('serviceName')
    .isString()
    .withMessage('Service name must be a string')
    .trim()
    .notEmpty()
    .withMessage('Service name is required')
    .isLength({ max: 80 })
    .withMessage('Service name cannot exceed 80 characters'),
  body('version')
    .isString()
    .withMessage('Version must be a string')
    .trim()
    .notEmpty()
    .withMessage('Version is required')
    .isLength({ max: 40 })
    .withMessage('Version cannot exceed 40 characters'),
  body('environment')
    .isString()
    .withMessage('Environment must be a string')
    .isIn(ENVIRONMENTS)
    .withMessage(`Environment must be one of: ${ENVIRONMENTS.join(', ')}`),
  body('status')
    .optional()
    .isString()
    .withMessage('Status must be a string')
    .isIn(DEPLOYMENT_STATUSES)
    .withMessage(`Status must be one of: ${DEPLOYMENT_STATUSES.join(', ')}`),
  body('deployedBy')
    .isString()
    .withMessage('Deployed by must be a string')
    .trim()
    .notEmpty()
    .withMessage('Deployed by is required')
    .isLength({ max: 80 })
    .withMessage('Deployed by cannot exceed 80 characters'),
  body('deployedAt')
    .optional()
    .isISO8601()
    .withMessage('deployedAt must be a valid ISO date'),
  body('notes')
    .optional()
    .isString()
    .withMessage('Notes must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Notes cannot exceed 500 characters'),
];

const updateDeploymentValidation = [
  ...idParamValidation,
  body('serviceName')
    .optional()
    .isString()
    .withMessage('Service name must be a string')
    .trim()
    .notEmpty()
    .withMessage('Service name cannot be empty')
    .isLength({ max: 80 })
    .withMessage('Service name cannot exceed 80 characters'),
  body('version')
    .optional()
    .isString()
    .withMessage('Version must be a string')
    .trim()
    .notEmpty()
    .withMessage('Version cannot be empty')
    .isLength({ max: 40 })
    .withMessage('Version cannot exceed 40 characters'),
  body('environment')
    .optional()
    .isString()
    .withMessage('Environment must be a string')
    .isIn(ENVIRONMENTS)
    .withMessage(`Environment must be one of: ${ENVIRONMENTS.join(', ')}`),
  body('status')
    .optional()
    .isString()
    .withMessage('Status must be a string')
    .isIn(DEPLOYMENT_STATUSES)
    .withMessage(`Status must be one of: ${DEPLOYMENT_STATUSES.join(', ')}`),
  body('deployedBy')
    .optional()
    .isString()
    .withMessage('Deployed by must be a string')
    .trim()
    .notEmpty()
    .withMessage('Deployed by cannot be empty')
    .isLength({ max: 80 })
    .withMessage('Deployed by cannot exceed 80 characters'),
  body('deployedAt')
    .optional()
    .isISO8601()
    .withMessage('deployedAt must be a valid ISO date'),
  body('notes')
    .optional()
    .isString()
    .withMessage('Notes must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Notes cannot exceed 500 characters'),
];

router.get('/', listDeploymentsValidation, validateRequest, getDeployments);
router.get('/:id', idParamValidation, validateRequest, getDeploymentById);
router.post('/', createDeploymentValidation, validateRequest, createDeployment);
router.put('/:id', updateDeploymentValidation, validateRequest, updateDeployment);
router.delete('/:id', idParamValidation, validateRequest, deleteDeployment);

module.exports = router;
