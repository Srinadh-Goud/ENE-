import { sanitizeErrorMessage } from './liveProbe.mjs';

/**
 * Classify raw Gemini Live / SDK / network errors into actionable, sanitized error objects.
 */
export function classifyProviderError(err) {
  const message = sanitizeErrorMessage(err);
  const lower = message.toLowerCase();

  if (lower.includes('gemini_api_key is missing') || lower.includes('api key is missing')) {
    return {
      code: 'MISSING_API_KEY',
      message: 'GEMINI_API_KEY is not configured on the backend. Add it to .env and restart the server.',
      retryable: false,
    };
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return {
      code: 'INVALID_API_KEY',
      message: 'Gemini API authentication was rejected. Verify GEMINI_API_KEY in .env.',
      retryable: false,
    };
  }

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      code: 'QUOTA_EXHAUSTED',
      message: 'Gemini API quota or rate limit exceeded. Wait briefly or check billing/quota limits.',
      retryable: false,
    };
  }

  if (
    lower.includes('not found') ||
    lower.includes('is not supported for bidigeneratecontent') ||
    lower.includes('unsupported model') ||
    lower.includes('model_not_found')
  ) {
    return {
      code: 'UNSUPPORTED_MODEL',
      message: `Selected Live model is not supported or unavailable for your key (${message}).`,
      retryable: false,
    };
  }

  if (
    lower.includes('invalid argument') ||
    lower.includes('invalid_argument') ||
    lower.includes('unsupported')
  ) {
    return {
      code: 'UNSUPPORTED_CONFIG',
      message: `Provider rejected the Live session configuration: ${message}`,
      retryable: false,
    };
  }

  if (
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed') ||
    lower.includes('network')
  ) {
    return {
      code: 'NETWORK_ERROR',
      message: `Unable to reach the Gemini Live API (${message}). Check internet connectivity and try again.`,
      retryable: true,
    };
  }

  if (lower.includes('timed out')) {
    return {
      code: 'PROVIDER_TIMEOUT',
      message: message,
      retryable: true,
    };
  }

  return {
    code: 'PROVIDER_ERROR',
    message,
    retryable: true,
  };
}
