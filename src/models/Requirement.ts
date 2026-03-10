import mongoose, { Document, Schema } from 'mongoose';

// ─── Sub-document interfaces ────────────────────────────────────────────────

export interface IPersona {
  role: string;
  description: string;
}

export interface IUserStory {
  as: string;
  iWant: string;
  soThat: string;
}

export interface IAcceptanceCriteria {
  given: string;
  when: string;
  then: string;
}

export interface IApiSuggestion {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  path: string;
  description: string;
}

export interface IComment {
  id: string;
  authorName: string;
  authorInitials: string;
  authorColor: string;
  text: string;
  createdAt: Date;
}

export interface IVersion {
  versionNumber: number;
  snapshot: object;
  savedAt: Date;
  note?: string;
}

// ─── Wizard answers interface ─────────────────────────────────────────────────

export interface IWizardAnswers {
  problem: string;
  users: string;
  action: string;
  trigger: string;
  inputs: string;
  outputs: string;
  rules: string;
  failures: string;
  priority: string;
  success: string;
}

// ─── Generated requirement interface ─────────────────────────────────────────

export interface IGeneratedRequirement {
  title: string;
  problemStatement: string;
  personas: IPersona[];
  featureDescription: string;
  userStories: IUserStory[];
  acceptanceCriteria: IAcceptanceCriteria[];
  businessRules: string[];
  edgeCases: string[];
  validationRules: string[];
  apiSuggestions: IApiSuggestion[];
  databaseChanges: string[];
  technicalNotes: string[];
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  estimatedEffort: string;
  completenessScore: number;
  missingItems: string[];
}

// ─── Main document interface ──────────────────────────────────────────────────

export interface IRequirement extends Document {
  templateType: string;
  wizardAnswers: IWizardAnswers;
  generatedRequirement: IGeneratedRequirement;
  comments: IComment[];
  versions: IVersion[];
  status: 'draft' | 'review' | 'approved' | 'archived';
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

// ─── Schemas ──────────────────────────────────────────────────────────────────

const PersonaSchema = new Schema<IPersona>({
  role: { type: String, required: true },
  description: { type: String, required: true },
}, { _id: false });

const UserStorySchema = new Schema<IUserStory>({
  as: { type: String, required: true },
  iWant: { type: String, required: true },
  soThat: { type: String, required: true },
}, { _id: false });

const AcceptanceCriteriaSchema = new Schema<IAcceptanceCriteria>({
  given: { type: String, required: true },
  when: { type: String, required: true },
  then: { type: String, required: true },
}, { _id: false });

const ApiSuggestionSchema = new Schema<IApiSuggestion>({
  method: { type: String, enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'], required: true },
  path: { type: String, required: true },
  description: { type: String, required: true },
}, { _id: false });

const CommentSchema = new Schema<IComment>({
  id: { type: String, required: true },
  authorName: { type: String, required: true },
  authorInitials: { type: String, required: true },
  authorColor: { type: String, default: '#6366f1' },
  text: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

const VersionSchema = new Schema<IVersion>({
  versionNumber: { type: Number, required: true },
  snapshot: { type: Schema.Types.Mixed, required: true },
  savedAt: { type: Date, default: Date.now },
  note: { type: String },
});

const WizardAnswersSchema = new Schema<IWizardAnswers>({
  problem: { type: String, default: '' },
  users: { type: String, default: '' },
  action: { type: String, default: '' },
  trigger: { type: String, default: '' },
  inputs: { type: String, default: '' },
  outputs: { type: String, default: '' },
  rules: { type: String, default: '' },
  failures: { type: String, default: '' },
  priority: { type: String, default: '' },
  success: { type: String, default: '' },
}, { _id: false });

const GeneratedRequirementSchema = new Schema<IGeneratedRequirement>({
  title: { type: String, required: true },
  problemStatement: { type: String, required: true },
  personas: [PersonaSchema],
  featureDescription: { type: String, required: true },
  userStories: [UserStorySchema],
  acceptanceCriteria: [AcceptanceCriteriaSchema],
  businessRules: [{ type: String }],
  edgeCases: [{ type: String }],
  validationRules: [{ type: String }],
  apiSuggestions: [ApiSuggestionSchema],
  databaseChanges: [{ type: String }],
  technicalNotes: [{ type: String }],
  priority: { type: String, enum: ['Critical', 'High', 'Medium', 'Low'], default: 'Medium' },
  estimatedEffort: { type: String, default: '3-5 days' },
  completenessScore: { type: Number, default: 0, min: 0, max: 100 },
  missingItems: [{ type: String }],
}, { _id: false });

// ─── Main Schema ──────────────────────────────────────────────────────────────

const RequirementSchema = new Schema<IRequirement>({
  templateType: {
    type: String,
    enum: ['feature', 'bug', 'report', 'api', 'dashboard', 'automation'],
    default: 'feature',
  },
  wizardAnswers: { type: WizardAnswersSchema, required: true },
  generatedRequirement: { type: GeneratedRequirementSchema, required: true },
  comments: [CommentSchema],
  versions: [VersionSchema],
  status: {
    type: String,
    enum: ['draft', 'review', 'approved', 'archived'],
    default: 'draft',
  },
  tags: [{ type: String }],
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
});

// ─── Indexes ──────────────────────────────────────────────────────────────────
RequirementSchema.index({ createdAt: -1 });
RequirementSchema.index({ status: 1 });
RequirementSchema.index({ templateType: 1 });
RequirementSchema.index({ 'generatedRequirement.title': 'text', 'wizardAnswers.problem': 'text' });

export const Requirement = mongoose.model<IRequirement>('Requirement', RequirementSchema);
