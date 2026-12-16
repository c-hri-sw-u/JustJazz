// What Cloudflare runs: decide.js, with a ledger that all the copies of it share.

import { DurableObject } from 'cloudflare:workers';
import { handle, Ledger } from './decide.js';

export class Purse extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ledger = new Ledger(ctx.storage, Number(env.DOLLARS_A_DAY));
  }
  open() { return this.ledger.open(); }
  add(dollars) { return this.ledger.add(dollars); }
}

export default {
  fetch(request, env, ctx) {
    const ledger = env.PURSE.get(env.PURSE.idFromName('all'));
    return handle(request, { ...env, ledger }, (p) => ctx.waitUntil(p));
  },
};
