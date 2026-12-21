const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const modelConsumers = [
  'api/analyze-lesson/index.js',
  'lib/endpoints/daily-plan.js',
  'api/questions/index.js',
  'scripts/ai-review-all-question-classifications.js',
  'scripts/generate-exams-sql.js',
  'scripts/import-all-exams.js',
  'scripts/ingest-exam-questions.js',
  'scripts/process-year.js',
  'scripts/process_geography_lesson.py',
];

test('batch and admin DeepSeek consumers stay on DeepSeek Flash', () => {
  for (const file of modelConsumers) {
    const source = fs.readFileSync(file, 'utf8');
    assert.match(source, /deepseek-flash/, file);
    assert.doesNotMatch(source, /process\.env\.DEEPSEEK_MODEL|os\.environ\.get\(["']DEEPSEEK_MODEL/, file);
  }
});

test('student-facing generation and the Barão chat use DeepSeek V4 Pro without reasoning output', () => {
  const source = fs.readFileSync('api/generate-questions/index.js', 'utf8');
  assert.match(source, /DEEPSEEK_MODEL = 'deepseek-v4-pro'/);
  assert.match(fs.readFileSync('api/simulado/index.js', 'utf8'), /DEEPSEEK_MODEL = 'deepseek-v4-pro'/);
  const chat = fs.readFileSync('api/baron-chat/index.js', 'utf8');
  assert.match(chat, /model: 'deepseek-v4-pro',\n\s+messages: messages/);
  assert.doesNotMatch(source, /deepseek-reasoner/);
  assert.match(source, /thinking: \{ type: 'disabled' \}/);
});

test('automation workflows cannot override DeepSeek Flash', () => {
  for (const file of [
    '.github/workflows/deepseek-question-audit.yml',
    '.github/workflows/process-geography-lesson.yml',
  ]) {
    const source = fs.readFileSync(file, 'utf8');
    assert.match(source, /DEEPSEEK_MODEL: deepseek-flash/, file);
    assert.doesNotMatch(source, /inputs\.model|vars\.DEEPSEEK_MODEL/, file);
  }
});
