import platform from "../platform/index.js";
import utils from "../utils.js";
import isURLSameOrigin from "./isURLSameOrigin.js";
import cookies from "./cookies.js";
import buildFullPath from "../core/buildFullPath.js";
import mergeConfig from "../core/mergeConfig.js";
import AxiosHeaders from "../core/AxiosHeaders.js";
import buildURL from "./buildURL.js";

/**
 * Resolves and finalizes the request configuration
 * Handles URL building, authentication, headers, XSRF tokens, etc.
 * 
 * @param {Object} config - The request configuration object
 * @returns {Object} The resolved configuration ready for the request
 */
export default (config) => {
  console.log('resolveConfig: Starting config resolution');
  console.log('resolveConfig: Input config:', config);
  
  // Merge with default config
  const newConfig = mergeConfig({}, config);
  console.log('resolveConfig: Config merged with defaults');

  // Extract key configuration properties
  let {data, withXSRFToken, xsrfHeaderName, xsrfCookieName, headers, auth} = newConfig;
  console.log('resolveConfig: Extracted - data:', data);
  console.log('resolveConfig: XSRF settings - withXSRFToken:', withXSRFToken, 'headerName:', xsrfHeaderName, 'cookieName:', xsrfCookieName);
  console.log('resolveConfig: Auth:', auth);

  // Convert headers to AxiosHeaders instance
  newConfig.headers = headers = AxiosHeaders.from(headers);
  console.log('resolveConfig: Headers converted to AxiosHeaders instance');

  // Build the complete URL with base URL and query params
  newConfig.url = buildURL(buildFullPath(newConfig.baseURL, newConfig.url, newConfig.allowAbsoluteUrls), config.params, config.paramsSerializer);
  console.log('resolveConfig: Final URL built:', newConfig.url);

  // HTTP basic authentication
  // Encode username:password in base64 and add Authorization header
  if (auth) {
    console.log('resolveConfig: Setting up HTTP basic authentication');
    const authString = 'Basic ' +
      btoa((auth.username || '') + ':' + (auth.password ? unescape(encodeURIComponent(auth.password)) : ''));
    headers.set('Authorization', authString);
    console.log('resolveConfig: Authorization header set');
  }

  let contentType;

  // Handle FormData content type
  if (utils.isFormData(data)) {
    console.log('resolveConfig: Data is FormData, handling content type');
    
    if (platform.hasStandardBrowserEnv || platform.hasStandardBrowserWebWorkerEnv) {
      // In standard browser environments, let the browser set the content type
      // (it will include the boundary parameter automatically)
      console.log('resolveConfig: Standard browser env detected, letting browser set Content-Type');
      headers.setContentType(undefined); // Let the browser set it
    } else if ((contentType = headers.getContentType()) !== false) {
      console.log('resolveConfig: Non-browser env, manually setting FormData Content-Type');
      console.log('resolveConfig: Current content type:', contentType);
      
      // fix semicolon duplication issue for ReactNative FormData implementation
      const [type, ...tokens] = contentType ? contentType.split(';').map(token => token.trim()).filter(Boolean) : [];
      const finalContentType = [type || 'multipart/form-data', ...tokens].join('; ');
      headers.setContentType(finalContentType);
      console.log('resolveConfig: Content-Type set to:', finalContentType);
    }
  }

  // Add xsrf header
  // This is only done if running in a standard browser environment.
  // Specifically not if we're in a web worker, or react-native.
  // XSRF (Cross-Site Request Forgery) protection

  if (platform.hasStandardBrowserEnv) {
    console.log('resolveConfig: Standard browser env, checking XSRF token requirements');
    
    // If withXSRFToken is a function, call it to determine if XSRF token should be added
    withXSRFToken && utils.isFunction(withXSRFToken) && (withXSRFToken = withXSRFToken(newConfig));
    console.log('resolveConfig: withXSRFToken resolved to:', withXSRFToken);

    // Add XSRF token if explicitly requested or if request is to same origin
    if (withXSRFToken || (withXSRFToken !== false && isURLSameOrigin(newConfig.url))) {
      console.log('resolveConfig: XSRF token required, attempting to read from cookie');
      
      // Read XSRF token from cookie
      const xsrfValue = xsrfHeaderName && xsrfCookieName && cookies.read(xsrfCookieName);
      console.log('resolveConfig: XSRF token value:', xsrfValue);

      if (xsrfValue) {
        // Set the XSRF token header
        headers.set(xsrfHeaderName, xsrfValue);
        console.log('resolveConfig: XSRF header set:', xsrfHeaderName, '=', xsrfValue);
      } else {
        console.log('resolveConfig: No XSRF token found in cookie');
      }
    } else {
      console.log('resolveConfig: XSRF token not required for this request');
    }
  } else {
    console.log('resolveConfig: Not in standard browser env, skipping XSRF');
  }

  console.log('resolveConfig: Configuration resolution complete');
  console.log('resolveConfig: Final config:', newConfig);
  return newConfig;
}

