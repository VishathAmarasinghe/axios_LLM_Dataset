/**
 * Throttle decorator - limits how often a function can be called
 * Ensures the function is called at most once per time interval
 * 
 * @param {Function} fn - The function to throttle
 * @param {Number} freq - Frequency in calls per second (e.g., 10 = max 10 calls/sec)
 * @return {Function} Returns [throttled function, flush function]
 */
function throttle(fn, freq) {
  console.log('throttle: Creating throttle wrapper for function:', fn.name);
  console.log('throttle: Frequency:', freq, 'calls per second');
  
  // Timestamp of last function invocation
  let timestamp = 0;
  
  // Calculate minimum time between calls in milliseconds
  let threshold = 1000 / freq;
  console.log('throttle: Threshold calculated:', threshold, 'ms');
  
  // Store the most recent arguments for deferred execution
  let lastArgs;
  
  // Timer for scheduled deferred execution
  let timer;

  /**
   * Invokes the actual function and updates state
   * @param {Array} args - Arguments to pass to the function
   * @param {Number} now - Current timestamp
   */
  const invoke = (args, now = Date.now()) => {
    console.log('throttle: Invoking function with args:', args);
    console.log('throttle: Timestamp:', now);
    
    // Update last execution timestamp
    timestamp = now;
    
    // Clear stored arguments since we're executing them
    lastArgs = null;
    
    // Clear any pending timer
    if (timer) {
      console.log('throttle: Clearing existing timer');
      clearTimeout(timer);
      timer = null;
    }
    
    // Execute the actual function
    fn(...args);
    console.log('throttle: Function invoked successfully');
  }

  /**
   * The throttled version of the function
   * Executes immediately if threshold time has passed, otherwise schedules for later
   */
  const throttled = (...args) => {
    console.log('throttle: Throttled function called with args:', args);
    
    const now = Date.now();
    const passed = now - timestamp;
    console.log('throttle: Time passed since last invocation:', passed, 'ms');
    
    // If enough time has passed, invoke immediately
    if (passed >= threshold) {
      console.log('throttle: Threshold met, invoking immediately');
      invoke(args, now);
    } else {
      // Otherwise, store the arguments for deferred execution
      console.log('throttle: Threshold not met, scheduling for later');
      lastArgs = args;
      
      // Schedule execution if not already scheduled
      if (!timer) {
        const delay = threshold - passed;
        console.log('throttle: Setting timer for', delay, 'ms');
        
        timer = setTimeout(() => {
          console.log('throttle: Timer fired, invoking with last args');
          timer = null;
          invoke(lastArgs)
        }, delay);
      } else {
        console.log('throttle: Timer already exists, updating lastArgs only');
      }
    }
  }

  /**
   * Flush function - immediately executes any pending call
   * Useful for cleanup when you want to ensure the last call executes
   */
  const flush = () => {
    console.log('throttle: Flush called');
    if (lastArgs) {
      console.log('throttle: Flushing pending call with args:', lastArgs);
      invoke(lastArgs);
    } else {
      console.log('throttle: No pending calls to flush');
    }
  };

  console.log('throttle: Returning throttled function and flush');
  return [throttled, flush];
}

export default throttle;
