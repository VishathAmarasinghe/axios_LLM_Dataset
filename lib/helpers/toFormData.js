'use strict';

import utils from '../utils.js';
import AxiosError from '../core/AxiosError.js';
// temporary hotfix to avoid circular references until AxiosURLSearchParams is refactored
import PlatformFormData from '../platform/node/classes/FormData.js';

/**
 * Determines if the given thing is a array or js object.
 * Used to decide if we should recursively visit the value's properties
 *
 * @param {string} thing - The object or array to be visited.
 *
 * @returns {boolean}
 */
function isVisitable(thing) {
  const result = utils.isPlainObject(thing) || utils.isArray(thing);
  console.log('isVisitable: Checking if visitable -', thing, '- Result:', result);
  return result;
}

/**
 * It removes the brackets from the end of a string
 * For example: "items[]" becomes "items"
 *
 * @param {string} key - The key of the parameter.
 *
 * @returns {string} the key without the brackets.
 */
function removeBrackets(key) {
  const result = utils.endsWith(key, '[]') ? key.slice(0, -2) : key;
  console.log('removeBrackets: Input:', key, '- Output:', result);
  return result;
}

/**
 * It takes a path, a key, and a boolean, and returns a string
 * Builds the final key name for the FormData entry
 * Examples: "user[name]", "user.name", "items[0]"
 *
 * @param {string} path - The path to the current key.
 * @param {string} key - The key of the current object being iterated over.
 * @param {string} dots - If true, the key will be rendered with dots instead of brackets.
 *
 * @returns {string} The path to the current key.
 */
function renderKey(path, key, dots) {
  console.log('renderKey: path:', path, ', key:', key, ', dots:', dots);
  
  if (!path) {
    console.log('renderKey: No path, returning key as-is:', key);
    return key;
  }
  
  const result = path.concat(key).map(function each(token, i) {
    // eslint-disable-next-line no-param-reassign
    token = removeBrackets(token);
    // First item or dot notation: just token, otherwise: [token]
    return !dots && i ? '[' + token + ']' : token;
  }).join(dots ? '.' : '');
  
  console.log('renderKey: Rendered key:', result);
  return result;
}

/**
 * If the array is an array and none of its elements are visitable, then it's a flat array.
 * A flat array contains only primitive values (strings, numbers, etc.), not objects or arrays
 *
 * @param {Array<any>} arr - The array to check
 *
 * @returns {boolean}
 */
function isFlatArray(arr) {
  const result = utils.isArray(arr) && !arr.some(isVisitable);
  console.log('isFlatArray: Checking array:', arr, '- Is flat:', result);
  return result;
}

const predicates = utils.toFlatObject(utils, {}, null, function filter(prop) {
  return /^is[A-Z]/.test(prop);
});

/**
 * Convert a data object to FormData
 *
 * @param {Object} obj
 * @param {?Object} [formData]
 * @param {?Object} [options]
 * @param {Function} [options.visitor]
 * @param {Boolean} [options.metaTokens = true]
 * @param {Boolean} [options.dots = false]
 * @param {?Boolean} [options.indexes = false]
 *
 * @returns {Object}
 **/

/**
 * It converts an object into a FormData object
 * This is the main export function that orchestrates the entire conversion
 *
 * @param {Object<any, any>} obj - The object to convert to form data.
 * @param {string} formData - The FormData object to append to.
 * @param {Object<string, any>} options
 *
 * @returns {FormData} The populated FormData object
 */
function toFormData(obj, formData, options) {
  console.log('toFormData: Starting conversion');
  console.log('toFormData: Input object:', obj);
  console.log('toFormData: Input formData:', formData);
  console.log('toFormData: Options:', options);
  
  if (!utils.isObject(obj)) {
    throw new TypeError('target must be an object');
  }

  // eslint-disable-next-line no-param-reassign
  // Create new FormData if not provided
  formData = formData || new (PlatformFormData || FormData)();
  console.log('toFormData: FormData instance ready');

  // eslint-disable-next-line no-param-reassign
  // Merge options with defaults
  options = utils.toFlatObject(options, {
    metaTokens: true,
    dots: false,
    indexes: false
  }, false, function defined(option, source) {
    // eslint-disable-next-line no-eq-null,eqeqeq
    return !utils.isUndefined(source[option]);
  });
  
  console.log('toFormData: Options merged:', options);

  const metaTokens = options.metaTokens;
  // eslint-disable-next-line no-use-before-define
  const visitor = options.visitor || defaultVisitor;
  const dots = options.dots;
  const indexes = options.indexes;
  const _Blob = options.Blob || typeof Blob !== 'undefined' && Blob;
  const useBlob = _Blob && utils.isSpecCompliantForm(formData);

  console.log('toFormData: Configuration - metaTokens:', metaTokens, ', dots:', dots, ', indexes:', indexes, ', useBlob:', useBlob);

  if (!utils.isFunction(visitor)) {
    throw new TypeError('visitor must be a function');
  }

  /**
   * Converts values to appropriate format for FormData
   * Handles dates, booleans, blobs, buffers, etc.
   */
  function convertValue(value) {
    console.log('toFormData.convertValue: Converting value:', value, '- Type:', typeof value);
    
    if (value === null) {
      console.log('toFormData.convertValue: Null value, returning empty string');
      return '';
    }

    if (utils.isDate(value)) {
      console.log('toFormData.convertValue: Date detected, converting to ISO string');
      return value.toISOString();
    }

    if (utils.isBoolean(value)) {
      console.log('toFormData.convertValue: Boolean detected, converting to string');
      return value.toString();
    }

    if (!useBlob && utils.isBlob(value)) {
      console.log('toFormData.convertValue: Blob detected but not supported');
      throw new AxiosError('Blob is not supported. Use a Buffer instead.');
    }

    if (utils.isArrayBuffer(value) || utils.isTypedArray(value)) {
      console.log('toFormData.convertValue: ArrayBuffer/TypedArray detected');
      const result = useBlob && typeof Blob === 'function' ? new Blob([value]) : Buffer.from(value);
      console.log('toFormData.convertValue: Converted to:', result);
      return result;
    }

    console.log('toFormData.convertValue: Returning value as-is');
    return value;
  }

  /**
   * Default visitor function that processes each value in the object
   * Determines how to add the value to FormData (directly, as JSON, as array, etc.)
   *
   * @param {*} value - The value being visited
   * @param {String|Number} key - The key for this value
   * @param {Array<String|Number>} path - The path to this value in the object tree
   * @this {FormData}
   *
   * @returns {boolean} return true to visit the each prop of the value recursively
   */
  function defaultVisitor(value, key, path) {
    console.log('toFormData.defaultVisitor: Visiting - key:', key, ', value:', value, ', path:', path);
    let arr = value;

    // Handle root-level objects (no path yet)
    if (value && !path && typeof value === 'object') {
      console.log('toFormData.defaultVisitor: Root-level object detected');
      
      // Keys ending with {} should be JSON stringified
      if (utils.endsWith(key, '{}')) {
        console.log('toFormData.defaultVisitor: Key ends with {}, stringifying to JSON');
        // eslint-disable-next-line no-param-reassign
        key = metaTokens ? key : key.slice(0, -2);
        // eslint-disable-next-line no-param-reassign
        value = JSON.stringify(value);
        console.log('toFormData.defaultVisitor: JSON stringified, new key:', key);
      } else if (
        (utils.isArray(value) && isFlatArray(value)) ||
        ((utils.isFileList(value) || utils.endsWith(key, '[]')) && (arr = utils.toArray(value))
        )) {
        // Handle flat arrays and file lists
        console.log('toFormData.defaultVisitor: Flat array or file list detected');
        // eslint-disable-next-line no-param-reassign
        key = removeBrackets(key);

        // Append each array element to FormData
        arr.forEach(function each(el, index) {
          console.log('toFormData.defaultVisitor: Processing array element', index, ':', el);
          !(utils.isUndefined(el) || el === null) && formData.append(
            // eslint-disable-next-line no-nested-ternary
            // Generate key based on indexes option: true="key[0]", null="key", false="key[]"
            indexes === true ? renderKey([key], index, dots) : (indexes === null ? key : key + '[]'),
            convertValue(el)
          );
        });
        console.log('toFormData.defaultVisitor: Array processing complete, returning false');
        return false;
      }
    }

    // If value is an object or array, return true to visit its properties recursively
    if (isVisitable(value)) {
      console.log('toFormData.defaultVisitor: Value is visitable, returning true for recursive visit');
      return true;
    }

    // For primitive values, add directly to FormData
    console.log('toFormData.defaultVisitor: Appending primitive value to FormData');
    const finalKey = renderKey(path, key, dots);
    const finalValue = convertValue(value);
    console.log('toFormData.defaultVisitor: Final key:', finalKey, ', Final value:', finalValue);
    formData.append(finalKey, finalValue);

    return false;
  }

  // Stack to track visited objects and detect circular references
  const stack = [];

  // Expose helper functions to the visitor
  const exposedHelpers = Object.assign(predicates, {
    defaultVisitor,
    convertValue,
    isVisitable
  });

  /**
   * Recursively builds the FormData by traversing the object tree
   * @param {*} value - Current value being processed
   * @param {Array} path - Current path in the object tree
   */
  function build(value, path) {
    console.log('toFormData.build: Building for value:', value, ', path:', path);
    
    if (utils.isUndefined(value)) {
      console.log('toFormData.build: Value is undefined, skipping');
      return;
    }

    // Detect circular references
    if (stack.indexOf(value) !== -1) {
      console.log('toFormData.build: Circular reference detected!');
      throw Error('Circular reference detected in ' + path.join('.'));
    }

    // Add to stack to track visited objects
    stack.push(value);
    console.log('toFormData.build: Added to stack, current depth:', stack.length);

    // Iterate over the value's properties
    utils.forEach(value, function each(el, key) {
      console.log('toFormData.build: Processing property - key:', key, ', value:', el);
      
      // Call the visitor function to determine how to handle this property
      const result = !(utils.isUndefined(el) || el === null) && visitor.call(
        formData, el, utils.isString(key) ? key.trim() : key, path, exposedHelpers
      );

      console.log('toFormData.build: Visitor returned:', result);
      
      // If visitor returns true, recursively visit this property's children
      if (result === true) {
        console.log('toFormData.build: Recursing into property:', key);
        build(el, path ? path.concat(key) : [key]);
      }
    });

    // Remove from stack after processing
    stack.pop();
    console.log('toFormData.build: Removed from stack, remaining depth:', stack.length);
  }

  if (!utils.isObject(obj)) {
    throw new TypeError('data must be an object');
  }

  // Start the recursive build process
  console.log('toFormData: Starting recursive build');
  build(obj);

  console.log('toFormData: Conversion complete, returning FormData');
  return formData;
}

export default toFormData;
