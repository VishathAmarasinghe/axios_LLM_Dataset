'use strict';

import utils from '../utils.js';

/**
 * Create an Error with the specified message, config, error code, request and response.
 *
 * @param {string} message The error message.
 * @param {string} [code] The error code (for example, 'ECONNABORTED').
 * @param {Object} [config] The config.
 * @param {Object} [request] The request.
 * @param {Object} [response] The response.
 *
 * @returns {Error} The created error.
 */
function AxiosError(message, code, config, request, response) {
  // Call parent Error constructor
  Error.call(this);

  // Capture stack trace for better debugging
  if (Error.captureStackTrace) {
    // V8 environments (Chrome, Node.js) - clean stack trace
    Error.captureStackTrace(this, this.constructor);
  } else {
    // Fallback for other environments
    this.stack = (new Error()).stack;
  }

  // Set error properties
  this.message = message;
  this.name = 'AxiosError';
  // Conditionally set optional properties if provided
  code && (this.code = code);
  config && (this.config = config);
  request && (this.request = request);
  if (response) {
    this.response = response;
    // Extract status code from response if available
    this.status = response.status ? response.status : null;
  }
}

// Set up prototype chain: AxiosError extends Error
utils.inherits(AxiosError, Error, {
  toJSON: function toJSON() {
    return {
      // Standard error properties (common across all environments)
      message: this.message,
      name: this.name,
      // Microsoft-specific error properties
      description: this.description,
      number: this.number,
      // Mozilla-specific error properties
      fileName: this.fileName,
      lineNumber: this.lineNumber,
      columnNumber: this.columnNumber,
      stack: this.stack,
      // Axios-specific properties
      config: utils.toJSONObject(this.config),
      code: this.code,
      status: this.status
    };
  }
});

const prototype = AxiosError.prototype;
const descriptors = {};

// Define standard error codes as static properties on AxiosError constructor
[
  'ERR_BAD_OPTION_VALUE',  // Invalid configuration option value
  'ERR_BAD_OPTION',        // Invalid configuration option
  'ECONNABORTED',          // Connection aborted
  'ETIMEDOUT',             // Request timeout
  'ERR_NETWORK',           // Network error
  'ERR_FR_TOO_MANY_REDIRECTS',  // Too many redirects
  'ERR_DEPRECATED',        // Deprecated feature usage
  'ERR_BAD_RESPONSE',      // Invalid response
  'ERR_BAD_REQUEST',       // Invalid request
  'ERR_CANCELED',          // Request canceled
  'ERR_NOT_SUPPORT',       // Feature not supported
  'ERR_INVALID_URL'        // Invalid URL
// eslint-disable-next-line func-names
].forEach(code => {
  // Create property descriptor for each error code
  descriptors[code] = {value: code};
});

// Attach error codes as static properties to AxiosError constructor
Object.defineProperties(AxiosError, descriptors);
// Mark instances as AxiosError for type checking
Object.defineProperty(prototype, 'isAxiosError', {value: true});

// Static factory method to create AxiosError from an existing error
// eslint-disable-next-line func-names
AxiosError.from = (error, code, config, request, response, customProps) => {
  // Create new instance with AxiosError prototype
  const axiosError = Object.create(prototype);

  // Copy all enumerable properties from the original error
  utils.toFlatObject(error, axiosError, function filter(obj) {
    // Stop at Error.prototype to avoid copying built-in properties
    return obj !== Error.prototype;
  }, prop => {
    // Exclude isAxiosError to set it correctly later
    return prop !== 'isAxiosError';
  });

  // Extract or use default error message
  const msg = error && error.message ? error.message : 'Error';

  // Prefer explicit code; otherwise copy the low-level error's code (e.g. ECONNREFUSED)
  const errCode = code == null && error ? error.code : code;
  // Initialize the AxiosError with all properties
  AxiosError.call(axiosError, msg, errCode, config, request, response);

  // Chain the original error on the standard field; non-enumerable to avoid JSON noise
  if (error && axiosError.cause == null) {
    Object.defineProperty(axiosError, 'cause', { value: error, configurable: true });
  }

  // Preserve original error name or use default
  axiosError.name = (error && error.name) || 'Error';

  // Merge any custom properties
  customProps && Object.assign(axiosError, customProps);

  return axiosError;
};

export default AxiosError;
