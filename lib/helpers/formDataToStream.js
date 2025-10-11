import util from 'util';
import {Readable} from 'stream';
import utils from "../utils.js";
import readBlob from "./readBlob.js";
import platform from "../platform/index.js";

// Alphabet for generating random boundary strings (alphanumeric + hyphen + underscore)
const BOUNDARY_ALPHABET = platform.ALPHABET.ALPHA_DIGIT + '-_';

// Text encoder for converting strings to Uint8Array bytes
const textEncoder = typeof TextEncoder === 'function' ? new TextEncoder() : new util.TextEncoder();
console.log('formDataToStream: TextEncoder initialized');

// CRLF (Carriage Return + Line Feed) - standard line ending for HTTP multipart
const CRLF = '\r\n';
const CRLF_BYTES = textEncoder.encode(CRLF);
const CRLF_BYTES_COUNT = 2;
console.log('formDataToStream: CRLF bytes:', CRLF_BYTES);

/**
 * Represents a single part of the multipart form data
 * Each part contains headers and the actual data/file content
 */
class FormDataPart {
  constructor(name, value) {
    console.log('FormDataPart: Creating new part - name:', name, ', value type:', typeof value);
    
    const {escapeName} = this.constructor;
    const isStringValue = utils.isString(value);
    console.log('FormDataPart: Is string value:', isStringValue);

    // Build Content-Disposition header with field name and optional filename
    let headers = `Content-Disposition: form-data; name="${escapeName(name)}"${
      !isStringValue && value.name ? `; filename="${escapeName(value.name)}"` : ''
    }${CRLF}`;
    console.log('FormDataPart: Content-Disposition header:', headers.trim());

    if (isStringValue) {
      // For string values, normalize line endings to CRLF and encode to bytes
      value = textEncoder.encode(String(value).replace(/\r?\n|\r\n?/g, CRLF));
      console.log('FormDataPart: String value encoded to bytes, length:', value.byteLength);
    } else {
      // For files/blobs, add Content-Type header
      const contentType = value.type || "application/octet-stream";
      headers += `Content-Type: ${contentType}${CRLF}`;
      console.log('FormDataPart: File/Blob detected, Content-Type:', contentType);
    }

    // Encode headers to bytes (headers end with double CRLF)
    this.headers = textEncoder.encode(headers + CRLF);
    console.log('FormDataPart: Headers encoded, byte length:', this.headers.byteLength);

    // Calculate content length
    this.contentLength = isStringValue ? value.byteLength : value.size;
    console.log('FormDataPart: Content length:', this.contentLength);

    // Total size = headers + content + trailing CRLF
    this.size = this.headers.byteLength + this.contentLength + CRLF_BYTES_COUNT;
    console.log('FormDataPart: Total part size:', this.size);

    this.name = name;
    this.value = value;
  }

  /**
   * Async generator that yields the part's data as chunks
   * Yields: headers, then content, then trailing CRLF
   */
  async *encode(){
    console.log('FormDataPart.encode: Starting to encode part:', this.name);
    
    // First, yield the headers
    yield this.headers;
    console.log('FormDataPart.encode: Headers yielded');

    const {value} = this;

    // Then yield the actual content
    if(utils.isTypedArray(value)) {
      // For string values (already encoded as TypedArray), yield directly
      console.log('FormDataPart.encode: Yielding TypedArray value');
      yield value;
    } else {
      // For blobs/files, use readBlob to stream the content
      console.log('FormDataPart.encode: Streaming blob/file value');
      yield* readBlob(value);
    }

    // Finally, yield trailing CRLF
    console.log('FormDataPart.encode: Yielding trailing CRLF');
    yield CRLF_BYTES;
  }

  /**
   * Escapes special characters in field/file names for HTTP headers
   * Replaces CR, LF, and quotes with percent-encoded values
   */
  static escapeName(name) {
      const escaped = String(name).replace(/[\r\n"]/g, (match) => ({
        '\r' : '%0D',
        '\n' : '%0A',
        '"' : '%22',
      }[match]));
      
      if (escaped !== name) {
        console.log('FormDataPart.escapeName: Escaped name from', name, 'to', escaped);
      }
      
      return escaped;
  }
}

/**
 * Converts FormData to a readable stream in multipart/form-data format
 * This is used for uploading form data with files in Node.js
 * 
 * @param {FormData} form - The FormData instance to convert
 * @param {Function} headersHandler - Callback to receive computed headers
 * @param {Object} options - Options for boundary generation
 * @returns {Readable} A readable stream of the multipart form data
 */
const formDataToStream = (form, headersHandler, options) => {
  console.log('formDataToStream: Starting conversion');
  console.log('formDataToStream: Options:', options);
  
  // Extract or generate boundary string
  const {
    tag = 'form-data-boundary',
    size = 25,
    boundary = tag + '-' + platform.generateString(size, BOUNDARY_ALPHABET)
  } = options || {};
  
  console.log('formDataToStream: Generated boundary:', boundary);

  if(!utils.isFormData(form)) {
    console.log('formDataToStream: Error - not a FormData instance');
    throw TypeError('FormData instance required');
  }

  // Validate boundary length (RFC 2046 specifies max 70 characters)
  if (boundary.length < 1 || boundary.length > 70) {
    console.log('formDataToStream: Error - invalid boundary length:', boundary.length);
    throw Error('boundary must be 10-70 characters long')
  }

  // Encode boundary markers
  // Each part starts with "--boundary\r\n"
  const boundaryBytes = textEncoder.encode('--' + boundary + CRLF);
  // Stream ends with "--boundary--\r\n"
  const footerBytes = textEncoder.encode('--' + boundary + '--' + CRLF);
  console.log('formDataToStream: Boundary bytes length:', boundaryBytes.byteLength);
  console.log('formDataToStream: Footer bytes length:', footerBytes.byteLength);
  
  // Start with footer size
  let contentLength = footerBytes.byteLength;

  // Convert all form entries to FormDataPart instances
  const parts = Array.from(form.entries()).map(([name, value]) => {
    console.log('formDataToStream: Processing form entry - name:', name);
    const part = new FormDataPart(name, value);
    contentLength += part.size;
    return part;
  });
  
  console.log('formDataToStream: Total parts:', parts.length);

  // Add boundary bytes for each part
  contentLength += boundaryBytes.byteLength * parts.length;

  // Ensure content length is a finite number
  contentLength = utils.toFiniteNumber(contentLength);
  console.log('formDataToStream: Total content length:', contentLength);

  // Build headers to be sent with the request
  const computedHeaders = {
    'Content-Type': `multipart/form-data; boundary=${boundary}`
  }

  // Only include Content-Length if it's calculable (not streaming blobs of unknown size)
  if (Number.isFinite(contentLength)) {
    computedHeaders['Content-Length'] = contentLength;
    console.log('formDataToStream: Content-Length header added:', contentLength);
  } else {
    console.log('formDataToStream: Content-Length is infinite, using chunked transfer');
  }

  console.log('formDataToStream: Computed headers:', computedHeaders);
  
  // Call the headers handler if provided
  headersHandler && headersHandler(computedHeaders);

  // Create and return a readable stream
  console.log('formDataToStream: Creating readable stream');
  return Readable.from((async function *() {
    console.log('formDataToStream: Stream generator started');
    
    // Yield each part with its boundary
    for(const part of parts) {
      console.log('formDataToStream: Yielding boundary for part:', part.name);
      yield boundaryBytes;
      
      console.log('formDataToStream: Yielding part data for:', part.name);
      yield* part.encode();
    }

    // Yield final boundary marker
    console.log('formDataToStream: Yielding footer boundary');
    yield footerBytes;
    
    console.log('formDataToStream: Stream complete');
  })());
};

export default formDataToStream;
