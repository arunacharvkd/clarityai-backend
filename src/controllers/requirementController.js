const Requirement = require('../models/Requirement');
const { generateRequirement, getFieldHint } = require('../services/claudeService');

// ── Helpers ──────────────────────────────────────────────────────────────────

function buildFallback(wizardAnswers, template) {
  const p = wizardAnswers.priority || '';
  const priorityMap = { '🔴': 'Critical', '🟠': 'High', '🟡': 'Medium', '🟢': 'Low' };
  const priority = priorityMap[p.slice(0, 2)] || 'Medium';
  const users = wizardAnswers.users || 'Operations Team';
  const action = wizardAnswers.action || 'complete the required action';

  return {
    title: `${template}: ${(wizardAnswers.problem || 'New requirement').split(' ').slice(0, 6).join(' ')}`,
    problemStatement: `${wizardAnswers.problem || 'A problem exists that needs resolution.'} This affects ${users}. A software solution is required.`,
    featureDescription: `${action} The feature will be triggered ${(wizardAnswers.trigger || 'on user request').toLowerCase()}. It will process ${wizardAnswers.inputs || 'user inputs'} and produce ${wizardAnswers.outputs || 'the expected output'}.`,
    personas: users.split(',').map(u => ({ role: u.trim(), description: 'Primary stakeholder for this requirement.' })),
    userStories: [
      { as: users.split(',')[0]?.trim() || 'a user', iWant: action.split('.')[0], soThat: wizardAnswers.success || 'the goal is achieved' },
      { as: 'an administrator', iWant: 'view audit logs of all activity', soThat: 'I can monitor and ensure compliance' },
      { as: 'a manager', iWant: 'receive notifications on completion', soThat: 'I stay informed without manual checks' },
    ],
    acceptanceCriteria: [
      { given: 'a logged-in authorised user', when: wizardAnswers.trigger || 'the feature is triggered', then: wizardAnswers.outputs || 'the expected output is produced' },
      { given: 'invalid or missing inputs', when: 'the user submits', then: 'a clear inline validation error is displayed' },
      { given: 'the operation succeeds', when: 'processing completes', then: 'a success confirmation is shown and data is persisted' },
      { given: 'a server or network error occurs', when: 'the request fails', then: 'a user-friendly error with retry option is shown' },
    ],
    businessRules: (wizardAnswers.rules || '').split(/[.,;]/).map(r => r.trim()).filter(r => r.length > 5).slice(0, 4),
    edgeCases: (wizardAnswers.failures || '').split(/[.,;]/).map(e => e.trim()).filter(e => e.length > 5).slice(0, 4),
    validationRules: ['All required fields must be filled before submission', 'Input lengths must not exceed defined maximums', 'Access is restricted to authorised roles only'],
    apiSuggestions: [
      { method: 'GET',    path: `/api/${template}s`,     description: 'List all records with pagination' },
      { method: 'POST',   path: `/api/${template}s`,     description: 'Create a new record' },
      { method: 'GET',    path: `/api/${template}s/:id`, description: 'Get a single record by ID' },
      { method: 'PUT',    path: `/api/${template}s/:id`, description: 'Update an existing record' },
      { method: 'DELETE', path: `/api/${template}s/:id`, description: 'Soft-delete a record' },
    ],
    databaseChanges: [`Create \`${template}s\` collection with required fields`, 'Add indexes on status, createdAt, and userId fields', 'Add audit trail fields: createdAt, updatedAt, createdBy'],
    technicalNotes: ['Consider caching for read-heavy queries', 'Implement pagination for large datasets', 'Add request rate limiting on write endpoints'],
    priority,
    estimatedEffort: '3-5 days',
    completenessScore: 60,
    missingItems: ['AI generation was unavailable — review and enhance each section'],
  };
}

// ── Controllers ──────────────────────────────────────────────────────────────

/**
 * POST /api/requirements/generate
 * Generate a new requirement document via AI and save to DB.
 */
exports.generate = async (req, res) => {
  try {
    const { wizardAnswers, template = 'feature' } = req.body;
    if (!wizardAnswers) return res.status(400).json({ success: false, message: 'wizardAnswers is required' });

    let aiData;
    try {
      aiData = await generateRequirement(wizardAnswers, template);
    } catch (aiErr) {
      console.warn('⚠️  AI generation failed, using fallback:', aiErr.message);
      aiData = buildFallback(wizardAnswers, template);
    }

    const requirement = new Requirement({
      ...aiData,
      template,
      wizardAnswers,
      status: 'draft',
    });

    await requirement.save();

    res.status(201).json({ success: true, data: requirement });
  } catch (err) {
    console.error('Generate error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/requirements
 * List all requirements with optional filtering & pagination.
 */
exports.list = async (req, res) => {
  try {
    const { page = 1, limit = 20, status, template, search } = req.query;
    const query = {};
    if (status)   query.status = status;
    if (template) query.template = template;
    if (search)   query.$text = { $search: search };

    const [docs, total] = await Promise.all([
      Requirement.find(query)
        .select('title template status priority completenessScore estimatedEffort createdAt updatedAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit))
        .lean(),
      Requirement.countDocuments(query),
    ]);

    res.json({
      success: true,
      data: docs,
      pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/requirements/:id
 * Get a single requirement by ID.
 */
exports.getById = async (req, res) => {
  try {
    const doc = await Requirement.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Requirement not found' });
    res.json({ success: true, data: doc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/requirements/:id
 * Update an existing requirement (saves a version snapshot first).
 */
exports.update = async (req, res) => {
  try {
    const doc = await Requirement.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Requirement not found' });

    // Save current state as version before modifying
    doc.saveVersion();

    const allowed = ['title', 'problemStatement', 'featureDescription', 'personas', 'userStories',
      'acceptanceCriteria', 'businessRules', 'edgeCases', 'validationRules',
      'apiSuggestions', 'databaseChanges', 'technicalNotes', 'priority',
      'estimatedEffort', 'status', 'completenessScore'];

    allowed.forEach(field => {
      if (req.body[field] !== undefined) doc[field] = req.body[field];
    });

    await doc.save();
    res.json({ success: true, data: doc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/requirements/:id
 * Soft-delete by archiving.
 */
exports.remove = async (req, res) => {
  try {
    const doc = await Requirement.findByIdAndUpdate(
      req.params.id,
      { status: 'archived' },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: 'Requirement not found' });
    res.json({ success: true, message: 'Requirement archived' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/requirements/:id/comments
 * Add a comment to a requirement.
 */
exports.addComment = async (req, res) => {
  try {
    const { author = 'Anonymous', text, color = '#6366f1' } = req.body;
    if (!text?.trim()) return res.status(400).json({ success: false, message: 'Comment text is required' });

    const initials = author.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    const doc = await Requirement.findByIdAndUpdate(
      req.params.id,
      { $push: { comments: { author, initials, color, text: text.trim() } } },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: 'Requirement not found' });

    const newComment = doc.comments[doc.comments.length - 1];
    res.status(201).json({ success: true, data: newComment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/requirements/:id/versions
 * Get version history for a requirement.
 */
exports.getVersions = async (req, res) => {
  try {
    const doc = await Requirement.findById(req.params.id).select('versions currentVersion title');
    if (!doc) return res.status(404).json({ success: false, message: 'Requirement not found' });
    res.json({ success: true, data: doc.versions, currentVersion: doc.currentVersion });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/requirements/hint
 * Get an AI clarification hint for a wizard field.
 */
exports.getHint = async (req, res) => {
  try {
    const { fieldLabel, userInput } = req.body;
    if (!fieldLabel || !userInput) return res.status(400).json({ success: false, message: 'fieldLabel and userInput required' });

    const hint = await getFieldHint(fieldLabel, userInput);
    res.json({ success: true, data: { hint } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/requirements/stats
 * Dashboard statistics.
 */
exports.getStats = async (req, res) => {
  try {
    const [total, byStatus, byTemplate, avgScore] = await Promise.all([
      Requirement.countDocuments({ status: { $ne: 'archived' } }),
      Requirement.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Requirement.aggregate([{ $group: { _id: '$template', count: { $sum: 1 } } }]),
      Requirement.aggregate([{ $group: { _id: null, avg: { $avg: '$completenessScore' } } }]),
    ]);
    res.json({
      success: true,
      data: {
        total,
        byStatus: Object.fromEntries(byStatus.map(s => [s._id, s.count])),
        byTemplate: Object.fromEntries(byTemplate.map(t => [t._id, t.count])),
        avgCompleteness: Math.round(avgScore[0]?.avg || 0),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
