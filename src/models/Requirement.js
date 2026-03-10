const mongoose = require('mongoose');

// ── Sub-schemas ──────────────────────────────────────────────────────────────

const PersonaSchema = new mongoose.Schema({
  role: { type: String, required: true },
  description: { type: String, required: true },
}, { _id: false });

const UserStorySchema = new mongoose.Schema({
  as: { type: String, required: true },
  iWant: { type: String, required: true },
  soThat: { type: String, required: true },
}, { _id: false });

const AcceptanceCriteriaSchema = new mongoose.Schema({
  given: { type: String, required: true },
  when: { type: String, required: true },
  then: { type: String, required: true },
}, { _id: false });

const ApiSuggestionSchema = new mongoose.Schema({
  method: { type: String, enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], required: true },
  path: { type: String, required: true },
  description: { type: String, required: true },
}, { _id: false });

const CommentSchema = new mongoose.Schema({
  author: { type: String, required: true, default: 'Anonymous' },
  initials: { type: String, required: true, default: 'AN' },
  color: { type: String, default: '#6366f1' },
  text: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

const VersionSchema = new mongoose.Schema({
  versionNumber: { type: Number, required: true },
  title: String,
  problemStatement: String,
  featureDescription: String,
  userStories: [UserStorySchema],
  acceptanceCriteria: [AcceptanceCriteriaSchema],
  businessRules: [String],
  savedAt: { type: Date, default: Date.now },
  savedBy: { type: String, default: 'user' },
}, { _id: false });

// ── Raw wizard answers ───────────────────────────────────────────────────────
const WizardAnswersSchema = new mongoose.Schema({
  problem:   { type: String, default: '' },
  users:     { type: String, default: '' },
  action:    { type: String, default: '' },
  trigger:   { type: String, default: '' },
  inputs:    { type: String, default: '' },
  outputs:   { type: String, default: '' },
  rules:     { type: String, default: '' },
  failures:  { type: String, default: '' },
  priority:  { type: String, default: '' },
  success:   { type: String, default: '' },
}, { _id: false });

// ── Main Requirement Schema ──────────────────────────────────────────────────
const RequirementSchema = new mongoose.Schema({
  // Identity
  title:              { type: String, required: true, trim: true },
  template:           { type: String, enum: ['feature', 'bug', 'report', 'api', 'dashboard', 'automation'], default: 'feature' },
  status:             { type: String, enum: ['draft', 'review', 'approved', 'archived'], default: 'draft' },

  // Core content
  problemStatement:   { type: String, required: true },
  featureDescription: { type: String, required: true },
  personas:           [PersonaSchema],
  userStories:        [UserStorySchema],
  acceptanceCriteria: [AcceptanceCriteriaSchema],
  businessRules:      [String],
  edgeCases:          [String],
  validationRules:    [String],

  // Technical
  apiSuggestions:     [ApiSuggestionSchema],
  databaseChanges:    [String],
  technicalNotes:     [String],

  // Meta
  priority:           { type: String, enum: ['Critical', 'High', 'Medium', 'Low'], default: 'Medium' },
  estimatedEffort:    { type: String, default: 'TBD' },
  completenessScore:  { type: Number, min: 0, max: 100, default: 0 },
  missingItems:       [String],

  // Wizard input snapshot
  wizardAnswers:      WizardAnswersSchema,

  // Collaboration
  comments:           [CommentSchema],

  // Version history (stores last 10 versions)
  versions:           [VersionSchema],
  currentVersion:     { type: Number, default: 1 },
}, {
  timestamps: true,   // adds createdAt, updatedAt automatically
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
});

// ── Indexes ──────────────────────────────────────────────────────────────────
RequirementSchema.index({ createdAt: -1 });
RequirementSchema.index({ status: 1 });
RequirementSchema.index({ template: 1 });
RequirementSchema.index({ title: 'text', problemStatement: 'text' });

// ── Methods ──────────────────────────────────────────────────────────────────

// Save current state as a new version before updating
RequirementSchema.methods.saveVersion = function () {
  const versionData = {
    versionNumber: this.currentVersion,
    title: this.title,
    problemStatement: this.problemStatement,
    featureDescription: this.featureDescription,
    userStories: this.userStories,
    acceptanceCriteria: this.acceptanceCriteria,
    businessRules: this.businessRules,
    savedAt: new Date(),
  };
  // Keep last 10 versions only
  if (this.versions.length >= 10) this.versions.shift();
  this.versions.push(versionData);
  this.currentVersion += 1;
};

module.exports = mongoose.model('Requirement', RequirementSchema);
