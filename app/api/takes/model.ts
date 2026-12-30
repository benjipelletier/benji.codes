export const MODEL = process.env.TAKES_MODEL || 'gpt-6.3-astra';

/** gpt-6.3-astra → "GPT-6.3 Astra" */
export const MODEL_NAME = MODEL.replace(/^gpt-/, 'GPT-').replace(/-([a-z])/g, (_, c: string) => ` ${c.toUpperCase()}`);
