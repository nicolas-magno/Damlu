import { createLearningTrail } from '../dist/learning-trail.js';
import { createHash } from 'node:crypto';
import { httpError, object } from './http-json.mjs';

export function cleanLearningSnapshot(state) {
  if (!object(state) || state.version !== 2 || !object(state.courses)) throw httpError(422, 'Progresso inválido.');
  const value = JSON.stringify(state);
  if (value.length > 180_000) throw httpError(413, 'Progresso muito grande.');
  return createLearningTrail({ account: 'validation', storage: { getItem: () => value } }).snapshot();
}

export class LearningService {
  constructor(store) { this.store = store; }
  account(session) {
    if (!session?.walletId || typeof session.email !== 'string' || !session.email.trim()) throw httpError(401, 'Entre na conta para salvar seu aprendizado.');
    // Wallet credentials are device-specific. Learning belongs to the authenticated identity.
    return createHash('sha256').update(session.email.trim().toLowerCase()).digest('hex');
  }
  async read(session) {
    const account = this.account(session);
    const db = await this.store.read();
    return db.learning?.[account] ?? { revision: 0, state: null };
  }
  async save(session, input) {
    const account = this.account(session);
    if (!object(input) || Object.keys(input).some(key => !['revision', 'state'].includes(key)) ||
        !Number.isSafeInteger(input.revision) || input.revision < 0) throw httpError(422, 'Versão de progresso inválida.');
    const state = cleanLearningSnapshot(input.state);
    return this.store.transact(db => {
      const current = db.learning?.[account] ?? { revision: 0, state: null };
      if (input.revision !== current.revision) return { conflict: true, ...current };
      db.learning ??= {};
      const saved = { revision: current.revision + 1, state, updatedAt: new Date().toISOString() };
      db.learning[account] = saved;
      return saved;
    });
  }
}
