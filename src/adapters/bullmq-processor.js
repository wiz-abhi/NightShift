import { types } from 'node:util';

export function createBullMqProcessor({ idempotency, describe, effect, UnrecoverableError }) {
  if (typeof idempotency?.run !== 'function') throw new TypeError('idempotency.run must be a function');
  if (typeof describe !== 'function') throw new TypeError('describe must be a function');
  if (typeof effect !== 'function' || types.isAsyncFunction(effect) || types.isGeneratorFunction(effect)) {
    throw new TypeError('effect must be a synchronous callback');
  }
  if (typeof UnrecoverableError !== 'function' || !(UnrecoverableError.prototype instanceof Error)) {
    throw new TypeError('UnrecoverableError must be the BullMQ error class');
  }

  return async function process(job) {
    const identity = await describe(job);
    const result = idempotency.run(identity, db => effect(db, job));
    switch (result.status) {
      case 'CREATED':
      case 'REPLAY':
        return result.receipt;
      case 'HOLD':
        throw new UnrecoverableError('RetryLedger intent conflict');
      default:
        throw new Error('Unexpected RetryLedger outcome');
    }
  };
}
