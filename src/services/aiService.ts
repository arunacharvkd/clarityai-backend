import Anthropic from '@anthropic-ai/sdk';
import { IGeneratedRequirement, IWizardAnswers } from '../models/Requirement';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const STEP_LABELS: Record<keyof IWizardAnswers, string> = {
  problem: 'Problem (Context)',
  users: 'Users (Personas)',
  action: 'Action (Behavior)',
  trigger: 'Trigger (Events)',
  inputs: 'Inputs (Data In)',
  outputs: 'Outputs (Data Out)',
  rules: 'Rules (Logic)',
  failures: 'Failures (Edge Cases)',
  priority: 'Priority (Business)',
  success: 'Success (Testing)',
};

// ─── Build fallback from raw answers if AI fails ──────────────────────────────
export function buildFallback(
  answers: IWizardAnswers,
  template: string
): IGeneratedRequirement {
  const priorityMap: Record<string, 'Critical' | 'High' | 'Medium' | 'Low'> = {
    '🔴': 'Critical', '🟠': 'High', '🟡': 'Medium', '🟢': 'Low',
  };
  const pLevel = priorityMap[answers.priority?.slice(0, 2) || ''] || 'Medium';
  const userList = answers.users
    ? answers.users.split(',').map(u => ({ role: u.trim(), description: 'Primary affected user' }))
    : [{ role: 'Operations Team', description: 'Primary affected user' }];

  const filledCount = Object.values(answers).filter(v => v && v.trim().length > 5).length;

  return {
    title: `${template.charAt(0).toUpperCase() + template.slice(1)}: ${(answers.problem || 'New Requirement').split(' ').slice(0, 6).join(' ')}`,
    problemStatement: `${answers.problem || 'Problem not specified.'} This impacts ${answers.users || 'the team'}. Resolving this will improve efficiency and reduce manual effort.`,
    personas: userList,
    featureDescription: `${answers.action || 'The system will perform the requested action.'} The trigger is: ${answers.trigger || 'on user request'}. Inputs required: ${answers.inputs || 'user-provided data'}. Expected output: ${answers.outputs || 'the result'}.`,
    userStories: [
      {
        as: userList[0]?.role || 'a user',
        iWant: answers.action?.split('.')[0] || 'complete this task',
        soThat: answers.success?.split('.')[0] || 'the goal is achieved',
      },
      {
        as: 'an administrator',
        iWant: 'monitor and audit all activity',
        soThat: 'I can ensure compliance and troubleshoot issues',
      },
    ],
    acceptanceCriteria: [
      {
        given: 'a logged-in user with appropriate permissions',
        when: answers.trigger || 'the user initiates the action',
        then: answers.outputs || 'the expected output is produced',
      },
      {
        given: 'invalid or missing inputs are submitted',
        when: 'the user attempts to proceed',
        then: 'a clear validation error message is displayed',
      },
      {
        given: 'a system error occurs',
        when: answers.failures || 'the system encounters an unexpected state',
        then: 'a user-friendly error message is shown with recovery options',
      },
    ],
    businessRules: (answers.rules || 'Standard validation rules apply')
      .split(/[.,;]/).map(r => r.trim()).filter(r => r.length > 4),
    edgeCases: (answers.failures || 'Handle errors gracefully')
      .split(/[.,;]/).map(e => e.trim()).filter(e => e.length > 4),
    validationRules: [
      'All required fields must be completed before submission',
      'Input formats must match the expected schema',
      'Access is restricted to authorised roles only',
    ],
    apiSuggestions: [
      { method: 'GET', path: `/api/${template}/list`, description: 'Retrieve paginated list of records' },
      { method: 'POST', path: `/api/${template}`, description: 'Create a new record' },
      { method: 'PUT', path: `/api/${template}/:id`, description: 'Update an existing record' },
      { method: 'DELETE', path: `/api/${template}/:id`, description: 'Delete a record' },
    ],
    databaseChanges: [
      `Add or extend collection/table for ${template} data`,
      'Add audit columns: created_at, updated_at, created_by',
    ],
    technicalNotes: [
      'Consider caching for read-heavy endpoints',
      'Implement pagination for large result sets',
      'Add structured logging for all state-changing operations',
    ],
    priority: pLevel,
    estimatedEffort: '3-5 days',
    completenessScore: Math.round((filledCount / 10) * 100),
    missingItems: Object.entries(answers)
      .filter(([, v]) => !v || v.trim().length < 5)
      .map(([k]) => STEP_LABELS[k as keyof IWizardAnswers] || k),
  };
}

// ─── Main AI generation function ──────────────────────────────────────────────
export async function generateWithAI(
  answers: IWizardAnswers,
  template: string
): Promise<IGeneratedRequirement> {
  const answersText = Object.entries(STEP_LABELS)
    .map(([key, label]) => `${label}: ${answers[key as keyof IWizardAnswers] || 'Not specified'}`)
    .join('\n');

  const systemPrompt = `You are an expert software product manager and requirement analyst.
Generate a comprehensive, developer-ready Product Requirement Document in JSON format ONLY.
No preamble, no markdown fences, no commentary — output ONLY the raw JSON object.
Use this exact structure:
{
  "title": "concise feature title (max 8 words)",
  "problemStatement": "2-3 sentence problem statement",
  "personas": [{"role": "...", "description": "..."}],
  "featureDescription": "3-4 sentence feature description",
  "userStories": [{"as": "...", "iWant": "...", "soThat": "..."}],
  "acceptanceCriteria": [{"given": "...", "when": "...", "then": "..."}],
  "businessRules": ["..."],
  "edgeCases": ["..."],
  "validationRules": ["..."],
  "apiSuggestions": [{"method": "GET|POST|PUT|DELETE|PATCH", "path": "/api/...", "description": "..."}],
  "databaseChanges": ["..."],
  "technicalNotes": ["..."],
  "priority": "Critical|High|Medium|Low",
  "estimatedEffort": "X-Y days",
  "completenessScore": 85,
  "missingItems": ["..."]
}
Generate at least 3 user stories, 4 acceptance criteria, 3 business rules, 3 edge cases, 3 API suggestions.`;

  const userPrompt = `Template type: ${template}\n\nUser inputs:\n${answersText}\n\nGenerate the complete requirement document.`;

  const message = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4000,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });

  const rawText = message.content
    .filter(block => block.type === 'text')
    .map(block => (block as { type: 'text'; text: string }).text)
    .join('\n');

  // Extract JSON even if model adds extra text
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No JSON found in AI response');
  }

  const parsed = JSON.parse(jsonMatch[0]) as IGeneratedRequirement;
  return parsed;
}

// ─── AI hint for wizard questions ─────────────────────────────────────────────
export async function getAIHint(fieldLabel: string, userInput: string): Promise<string> {
  const message = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 200,
    system: 'You are a helpful requirement analyst. Given a user\'s input for a product requirement field, provide 1-2 concise clarifying questions or improvement suggestions. Be specific. Max 2 sentences.',
    messages: [{
      role: 'user',
      content: `Field: ${fieldLabel}\nUser wrote: "${userInput}"\n\nProvide a brief clarification suggestion.`,
    }],
  });

  return message.content
    .filter(b => b.type === 'text')
    .map(b => (b as { type: 'text'; text: string }).text)
    .join('');
}
