const express = require('express');
const { getDashboardStats } = require('../controllers/dashboardController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Dashboard metrics require a valid JWT.
router.use(protect);

router.get('/', getDashboardStats);

module.exports = router;
