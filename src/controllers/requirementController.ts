import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { Requirement } from '../models/Requirement';
import { generateWithAI, buildFallback, getAIHint } from '../services/aiService';

// ─── GET /api/requirements ────────────────────────────────────────────────────
export const getRequirements = async (req: Request, res: Response): Promise<void> => {
  try {
    const { page = 1, limit = 10, status, template, search } = req.query;

    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (template) filter.templateType = template;
    if (search) {
      filter.$text = { $search: search as string };
    }

    const skip = (Number(page) - 1) * Number(limit);
    const total = await Requirement.countDocuments(filter);
    const requirements = await Requirement.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .select('-versions'); // exclude version history from list view

    res.json({
      success: true,
      data: requirements,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error('getRequirements error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch requirements' });
  }
};

// ─── GET /api/requirements/:id ────────────────────────────────────────────────
export const getRequirementById = async (req: Request, res: Response): Promise<void> => {
  try {
    const requirement = await Requirement.findById(req.params.id);
    if (!requirement) {
      res.status(404).json({ success: false, message: 'Requirement not found' });
      return;
    }
    res.json({ success: true, data: requirement });
  } catch (error) {
    console.error('getRequirementById error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch requirement' });
  }
};

// ─── POST /api/requirements/generate ─────────────────────────────────────────
export const generateRequirement = async (req: Request, res: Response): Promise<void> => {
  try {
    const { wizardAnswers, templateType = 'feature' } = req.body;

    if (!wizardAnswers) {
      res.status(400).json({ success: false, message: 'wizardAnswers is required' });
      return;
    }

    let generated;
    let aiUsed = true;

    try {
      generated = await generateWithAI(wizardAnswers, templateType);
    } catch (aiError) {
      console.warn('AI generation failed, using fallback:', aiError);
      generated = buildFallback(wizardAnswers, templateType);
      aiUsed = false;
    }

    // Save to MongoDB
    const requirement = new Requirement({
      templateType,
      wizardAnswers,
      generatedRequirement: generated,
      versions: [{
        versionNumber: 1,
        snapshot: generated,
        savedAt: new Date(),
        note: 'Initial generation',
      }],
      status: 'draft',
    });

    await requirement.save();

    res.status(201).json({
      success: true,
      data: requirement,
      meta: { aiUsed },
    });
  } catch (error) {
    console.error('generateRequirement error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate requirement' });
  }
};

// ─── PUT /api/requirements/:id ────────────────────────────────────────────────
export const updateRequirement = async (req: Request, res: Response): Promise<void> => {
  try {
    const { generatedRequirement, status, tags, versionNote } = req.body;

    const requirement = await Requirement.findById(req.params.id);
    if (!requirement) {
      res.status(404).json({ success: false, message: 'Requirement not found' });
      return;
    }

    // Save a version snapshot before updating
    if (generatedRequirement) {
      const nextVersion = (requirement.versions?.length || 0) + 1;
      requirement.versions.push({
        versionNumber: nextVersion,
        snapshot: requirement.generatedRequirement,
        savedAt: new Date(),
        note: versionNote || `Version ${nextVersion}`,
      });
      requirement.generatedRequirement = generatedRequirement;
    }

    if (status) requirement.status = status;
    if (tags) requirement.tags = tags;

    await requirement.save();
    res.json({ success: true, data: requirement });
  } catch (error) {
    console.error('updateRequirement error:', error);
    res.status(500).json({ success: false, message: 'Failed to update requirement' });
  }
};

// ─── DELETE /api/requirements/:id ─────────────────────────────────────────────
export const deleteRequirement = async (req: Request, res: Response): Promise<void> => {
  try {
    const requirement = await Requirement.findByIdAndDelete(req.params.id);
    if (!requirement) {
      res.status(404).json({ success: false, message: 'Requirement not found' });
      return;
    }
    res.json({ success: true, message: 'Requirement deleted successfully' });
  } catch (error) {
    console.error('deleteRequirement error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete requirement' });
  }
};

// ─── POST /api/requirements/:id/comments ──────────────────────────────────────
export const addComment = async (req: Request, res: Response): Promise<void> => {
  try {
    const { authorName, authorInitials, authorColor, text } = req.body;

    if (!text?.trim()) {
      res.status(400).json({ success: false, message: 'Comment text is required' });
      return;
    }

    const requirement = await Requirement.findById(req.params.id);
    if (!requirement) {
      res.status(404).json({ success: false, message: 'Requirement not found' });
      return;
    }

    const comment = {
      id: uuidv4(),
      authorName: authorName || 'Anonymous',
      authorInitials: authorInitials || 'AN',
      authorColor: authorColor || '#6366f1',
      text: text.trim(),
      createdAt: new Date(),
    };

    requirement.comments.push(comment);
    await requirement.save();

    res.status(201).json({ success: true, data: comment });
  } catch (error) {
    console.error('addComment error:', error);
    res.status(500).json({ success: false, message: 'Failed to add comment' });
  }
};

// ─── DELETE /api/requirements/:id/comments/:commentId ─────────────────────────
export const deleteComment = async (req: Request, res: Response): Promise<void> => {
  try {
    const requirement = await Requirement.findById(req.params.id);
    if (!requirement) {
      res.status(404).json({ success: false, message: 'Requirement not found' });
      return;
    }

    requirement.comments = requirement.comments.filter(c => c.id !== req.params.commentId);
    await requirement.save();

    res.json({ success: true, message: 'Comment deleted' });
  } catch (error) {
    console.error('deleteComment error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete comment' });
  }
};

// ─── POST /api/requirements/ai-hint ───────────────────────────────────────────
export const getHint = async (req: Request, res: Response): Promise<void> => {
  try {
    const { fieldLabel, userInput } = req.body;

    if (!fieldLabel || !userInput || userInput.length < 10) {
      res.status(400).json({ success: false, message: 'fieldLabel and userInput (min 10 chars) required' });
      return;
    }

    const hint = await getAIHint(fieldLabel, userInput);
    res.json({ success: true, data: { hint } });
  } catch (error) {
    console.error('getHint error:', error);
    res.status(500).json({ success: false, message: 'Failed to get AI hint' });
  }
};

// ─── GET /api/requirements/stats ──────────────────────────────────────────────
export const getStats = async (_req: Request, res: Response): Promise<void> => {
  try {
    const [total, byStatus, byTemplate, avgScore] = await Promise.all([
      Requirement.countDocuments(),
      Requirement.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Requirement.aggregate([{ $group: { _id: '$templateType', count: { $sum: 1 } } }]),
      Requirement.aggregate([{ $group: { _id: null, avg: { $avg: '$generatedRequirement.completenessScore' } } }]),
    ]);

    res.json({
      success: true,
      data: {
        total,
        byStatus: Object.fromEntries(byStatus.map(s => [s._id, s.count])),
        byTemplate: Object.fromEntries(byTemplate.map(t => [t._id, t.count])),
        avgCompletenessScore: Math.round(avgScore[0]?.avg || 0),
      },
    });
  } catch (error) {
    console.error('getStats error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch stats' });
  }
};
