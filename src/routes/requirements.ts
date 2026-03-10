import { Router } from 'express';
import {
  getRequirements,
  getRequirementById,
  generateRequirement,
  updateRequirement,
  deleteRequirement,
  addComment,
  deleteComment,
  getHint,
  getStats,
} from '../controllers/requirementController';

const router = Router();

// Stats
router.get('/stats', getStats);

// AI Hint (no DB)
router.post('/ai-hint', getHint);

// CRUD
router.get('/', getRequirements);
router.get('/:id', getRequirementById);
router.post('/generate', generateRequirement);
router.put('/:id', updateRequirement);
router.delete('/:id', deleteRequirement);

// Comments
router.post('/:id/comments', addComment);
router.delete('/:id/comments/:commentId', deleteComment);

export default router;
