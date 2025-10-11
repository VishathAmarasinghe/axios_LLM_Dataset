'use strict';

import utils from './../utils.js';

// RawAxiosHeaders whose duplicates are ignored by node
// c.f. https://nodejs.org/api/http.html#http_message_headers
const ignoreDuplicateOf = utils.toObjectSet([
  'age', 'authorization', 'content-length', 'content-type', 'etag',
  'expires', 'from', 'host', 'if-modified-since', 'if-unmodified-since',
  'last-modified', 'location', 'max-forwards', 'proxy-authorization',
  'referer', 'retry-after', 'user-agent'
]);

/**
 * Parse headers into an object
 *
 * ```
 * Date: Wed, 27 Aug 2014 08:58:49 GMT
 * Content-Type: application/json
 * Connection: keep-alive
 * Transfer-Encoding: chunked
 * ```
 *
 * @param {String} rawHeaders Headers needing to be parsed
 *
 * @returns {Object} Headers parsed into an object
 */
export default rawHeaders => {
  console.log('parseHeaders: Starting to parse headers');
  console.log('parseHeaders: Raw headers input:', rawHeaders);
  
  // Initialize an empty object to store parsed headers
  const parsed = {};
  let key;
  let val;
  let i;

  // Split headers by newline and process each line
  rawHeaders && rawHeaders.split('\n').forEach(function parser(line) {
    console.log('parseHeaders: Processing line:', line);
    
    // Find the colon separator between header name and value
    i = line.indexOf(':');
    
    // Extract header name (before colon) and convert to lowercase
    key = line.substring(0, i).trim().toLowerCase();
    
    // Extract header value (after colon)
    val = line.substring(i + 1).trim();
    
    console.log('parseHeaders: Parsed - key:', key, ', value:', val);

    // Skip if no key exists, or if this is a duplicate header that should be ignored
    if (!key || (parsed[key] && ignoreDuplicateOf[key])) {
      console.log('parseHeaders: Skipping header - empty key or duplicate of ignore list');
      return;
    }

    // Special handling for 'set-cookie' headers - store as an array
    // because multiple Set-Cookie headers should be preserved separately
    if (key === 'set-cookie') {
      if (parsed[key]) {
        // If set-cookie already exists, push to the array
        parsed[key].push(val);
        console.log('parseHeaders: Added to existing set-cookie array:', parsed[key]);
      } else {
        // First set-cookie header, initialize as array
        parsed[key] = [val];
        console.log('parseHeaders: Initialized set-cookie array:', parsed[key]);
      }
    } else {
      // For other headers, concatenate duplicates with comma separator
      parsed[key] = parsed[key] ? parsed[key] + ', ' + val : val;
      console.log('parseHeaders: Set header value:', key, '=', parsed[key]);
    }
  });

  console.log('parseHeaders: Final parsed headers:', parsed);
  return parsed;
};
