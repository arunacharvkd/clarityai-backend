const fetch = (...args) => import('node-fetch').then(({ default: f }) => f(...args));

const ANTHROPIC_API = 'https://api.anthropic.com/v1/messages';

/**
 * Core wrapper around the Anthropic Messages API.
 */
async function callClaude(userPrompt, systemPrompt, maxTokens = 4000) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');

  const response = await fetch(ANTHROPIC_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Anthropic API error: ${response.status}`);
  }

  const data = await response.json();
  if (data.error) throw new Error(data.error.message);
  return data.content?.map(b => b.text || '').join('\n') || '';
}

/**
 * Generate a full structured requirement document from wizard answers.
 */
async function generateRequirement(wizardAnswers, template) {
  const answersBlock = `
Problem:    ${wizardAnswers.problem     || 'Not specified'}
Users:      ${wizardAnswers.users       || 'Not specified'}
Action:     ${wizardAnswers.action      || 'Not specified'}
Trigger:    ${wizardAnswers.trigger     || 'Not specified'}
Inputs:     ${wizardAnswers.inputs      || 'Not specified'}
Outputs:    ${wizardAnswers.outputs     || 'Not specified'}
Rules:      ${wizardAnswers.rules       || 'Not specified'}
Failures:   ${wizardAnswers.failures    || 'Not specified'}
Priority:   ${wizardAnswers.priority    || 'Not specified'}
Success:    ${wizardAnswers.success     || 'Not specified'}
`.trim();

  const system = `You are a senior product manager and requirement analyst. 
Generate a complete, developer-ready requirement document as a single valid JSON object.
Output ONLY the raw JSON — no markdown fences, no explanation, no preamble.
Use exactly this schema:
{
  "title": "concise feature title (max 8 words)",
  "problemStatement": "2-3 sentences describing the problem",
  "featureDescription": "3-4 sentences describing the solution",
  "personas": [{"role": "...", "description": "..."}],
  "userStories": [{"as": "...", "iWant": "...", "soThat": "..."}],
  "acceptanceCriteria": [{"given": "...", "when": "...", "then": "..."}],
  "businessRules": ["rule 1", "rule 2"],
  "edgeCases": ["edge case 1", "edge case 2"],
  "validationRules": ["validation 1", "validation 2"],
  "apiSuggestions": [{"method": "GET", "path": "/api/...", "description": "..."}],
  "databaseChanges": ["change 1", "change 2"],
  "technicalNotes": ["note 1", "note 2"],
  "priority": "High",
  "estimatedEffort": "3-5 days",
  "completenessScore": 85,
  "missingItems": ["item 1"]
}
Generate at least 3 user stories, 4 acceptance criteria, 3 business rules, 2 edge cases, 2 api suggestions.`;

  const prompt = `Template: ${template}\n\nWizard answers:\n${answersBlock}\n\nGenerate the requirement document JSON now.`;

  const raw = await callClaude(prompt, system, 4000);
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('No valid JSON in AI response');
  return JSON.parse(match[0]);
}

/**
 * Get AI clarification hint for a single wizard field.
 */
async function getFieldHint(fieldLabel, userInput) {
  if (!userInput || userInput.length < 12) return null;

  const system = `You are a helpful requirement analyst. 
Given a user's input for a specific requirement field, provide 1-2 short, actionable clarifying questions or improvement suggestions.
Be specific and concise — max 2 sentences. Focus on what's vague or missing.`;

  const prompt = `Field: "${fieldLabel}"\nUser input: "${userInput}"\n\nProvide a brief clarification suggestion.`;

  return callClaude(prompt, system, 200);
}

module.exports = { generateRequirement, getFieldHint };
