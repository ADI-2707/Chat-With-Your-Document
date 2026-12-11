const SUMMARY_TRIGGER_PATTERN =
  /\b(summari[sz]e|summary|describe|overview|tl;?dr|takeaways?|main\s+points?|what\s+(?:is|are)\s+(?:this|the)\s+(?:doc|document|file|pdf|report|it)\s+about)\b/i;

const GENERIC_SUMMARY_WORDS = new Set([
  'a',
  'about',
  'all',
  'an',
  'and',
  'are',
  'brief',
  'briefly',
  'can',
  'contents',
  'could',
  'describe',
  'do',
  'doc',
  'docs',
  'document',
  'documents',
  'entire',
  'file',
  'files',
  'for',
  'full',
  'give',
  'highlights',
  'in',
  'is',
  'it',
  'its',
  'key',
  'main',
  'me',
  'my',
  'of',
  'on',
  'overview',
  'pdf',
  'pdfs',
  'please',
  'points',
  'provide',
  'quick',
  'report',
  'short',
  'summarise',
  'summarize',
  'summary',
  'takeaway',
  'takeaways',
  'tell',
  'the',
  'these',
  'this',
  'those',
  'tldr',
  'tl',
  'dr',
  'to',
  'upload',
  'uploaded',
  'what',
  'whole',
  'would',
  'you',
]);

export function detectSummaryIntent(question: string): boolean {
  const normalized = question.trim();
  if (!normalized || !SUMMARY_TRIGGER_PATTERN.test(normalized)) {
    return false;
  }

  const tokens = normalized
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const specificTokens = tokens.filter((token) => !GENERIC_SUMMARY_WORDS.has(token));
  return specificTokens.length === 0;
}
