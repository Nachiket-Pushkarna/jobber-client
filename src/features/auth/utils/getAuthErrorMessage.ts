export const getAuthErrorMessage = (error: unknown, fallback: string): string => {
  if (typeof error !== 'object' || error === null) {
    return fallback;
  }

  const candidate = error as { data?: unknown; message?: unknown };
  if (typeof candidate.message === 'string') {
    return candidate.message;
  }

  if (typeof candidate.data === 'object' && candidate.data !== null) {
    const dataMessage = (candidate.data as { message?: unknown }).message;
    if (typeof dataMessage === 'string') {
      return dataMessage;
    }
  }

  return fallback;
};
