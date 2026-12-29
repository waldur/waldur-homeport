/** Nested errors, such as the server's {phase1: {encryption: [...]}}, as lines. */
export const flattenErrors = (error: unknown): string[] => {
  if (!error) {
    return [];
  }
  if (typeof error === 'string') {
    return [error];
  }
  if (Array.isArray(error)) {
    return error.flatMap(flattenErrors);
  }
  if (typeof error === 'object') {
    return Object.values(error).flatMap(flattenErrors);
  }
  return [String(error)];
};
