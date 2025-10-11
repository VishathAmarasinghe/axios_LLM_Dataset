import CanceledError from "../cancel/CanceledError.js";
import AxiosError from "../core/AxiosError.js";
import utils from '../utils.js';

/**
 * Composes multiple abort signals into a single signal with optional timeout
 * This allows combining multiple cancellation sources (user abort, timeout, etc.)
 * 
 * @param {Array} signals - Array of AbortSignal objects to compose
 * @param {Number} timeout - Optional timeout in milliseconds
 * @returns {AbortSignal} A composed signal that triggers when any source signal aborts
 */
const composeSignals = (signals, timeout) => {
  console.log('composeSignals: Starting signal composition');
  console.log('composeSignals: Input signals:', signals);
  console.log('composeSignals: Timeout:', timeout);
  
  // Filter out null/undefined signals and get the count
  const {length} = (signals = signals ? signals.filter(Boolean) : []);
  console.log('composeSignals: Filtered signals count:', length);

  // Only create composed signal if there are signals or a timeout
  if (timeout || length) {
    console.log('composeSignals: Creating new AbortController');
    let controller = new AbortController();

    let aborted;

    // Handler that gets called when any signal aborts
    const onabort = function (reason) {
      console.log('composeSignals: onabort triggered with reason:', reason);
      
      if (!aborted) {
        console.log('composeSignals: First abort detected, processing...');
        aborted = true;
        
        // Clean up all listeners
        unsubscribe();
        
        // Determine the error to use
        const err = reason instanceof Error ? reason : this.reason;
        console.log('composeSignals: Error determined:', err);
        
        // Abort the controller with appropriate error
        controller.abort(err instanceof AxiosError ? err : new CanceledError(err instanceof Error ? err.message : err));
        console.log('composeSignals: Controller aborted');
      } else {
        console.log('composeSignals: Already aborted, ignoring');
      }
    }

    // Set up timeout timer if timeout is specified
    let timer = timeout && setTimeout(() => {
      console.log('composeSignals: Timeout reached, triggering abort');
      timer = null;
      onabort(new AxiosError(`timeout ${timeout} of ms exceeded`, AxiosError.ETIMEDOUT))
    }, timeout)
    
    if (timer) {
      console.log('composeSignals: Timer set for', timeout, 'ms');
    }

    // Cleanup function to remove all listeners and clear timer
    const unsubscribe = () => {
      console.log('composeSignals: Unsubscribing from all signals');
      
      if (signals) {
        // Clear timeout if exists
        timer && clearTimeout(timer);
        timer = null;
        
        // Remove listeners from all signals
        signals.forEach(signal => {
          console.log('composeSignals: Unsubscribing from signal:', signal);
          signal.unsubscribe ? signal.unsubscribe(onabort) : signal.removeEventListener('abort', onabort);
        });
        signals = null;
        console.log('composeSignals: All signals unsubscribed');
      }
    }

    // Attach abort listener to each input signal
    signals.forEach((signal) => {
      console.log('composeSignals: Adding abort listener to signal:', signal);
      signal.addEventListener('abort', onabort);
    });

    // Get the composed signal from the controller
    const {signal} = controller;
    console.log('composeSignals: Composed signal created:', signal);

    // Add custom unsubscribe method to the signal
    signal.unsubscribe = () => utils.asap(unsubscribe);
    console.log('composeSignals: Unsubscribe method attached to signal');

    return signal;
  }
  
  console.log('composeSignals: No signals or timeout, returning undefined');
}

export default composeSignals;
