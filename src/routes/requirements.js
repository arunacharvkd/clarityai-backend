const express = require('express');
const { body, param, query } = require('express-validator');
const ctrl = require('../controllers/requirementController');
const validate = require('../middleware/validate');

const router = express.Router();

// Stats (before :id routes to avoid conflict)
router.get('/stats', ctrl.getStats);

// AI hint for wizard
router.post('/hint',
  body('fieldLabel').notEmpty().withMessage('fieldLabel is required'),
  body('userInput').notEmpty().withMessage('userInput is required'),
  validate,
  ctrl.getHint
);

// Generate new requirement
router.post('/generate',
  body('wizardAnswers').isObject().withMessage('wizardAnswers must be an object'),
  body('template').optional().isIn(['feature', 'bug', 'report', 'api', 'dashboard', 'automation']),
  validate,
  ctrl.generate
);

// List requirements
router.get('/',
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['draft', 'review', 'approved', 'archived']),
  query('template').optional().isIn(['feature', 'bug', 'report', 'api', 'dashboard', 'automation']),
  validate,
  ctrl.list
);

// Get single
router.get('/:id',
  param('id').isMongoId().withMessage('Invalid requirement ID'),
  validate,
  ctrl.getById
);

// Update
router.put('/:id',
  param('id').isMongoId().withMessage('Invalid requirement ID'),
  validate,
  ctrl.update
);

// Delete (soft)
router.delete('/:id',
  param('id').isMongoId().withMessage('Invalid requirement ID'),
  validate,
  ctrl.remove
);

// Comments
router.post('/:id/comments',
  param('id').isMongoId(),
  body('text').notEmpty().withMessage('Comment text is required'),
  validate,
  ctrl.addComment
);

// Version history
router.get('/:id/versions',
  param('id').isMongoId(),
  validate,
  ctrl.getVersions
);

module.exports = router;
