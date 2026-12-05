import { randomUUID } from 'node:crypto';
import { assessClaim, BASE_EVIDENCE, quoteShare, SCENARIOS, successionPolicy, validatePolicy, WINDOW_MS } from './succession-policy.mjs';

export { successionPolicy };

const STRUCTURE = 'estrutura-cartorio';
const GUARDIANS = ['guardiao-1', 'guardiao-2', 'guardiao-3'];
const GUARDIAN_POOL = [...GUARDIANS, 'guardiao-4'];
const NOTICE_CHANNELS = new Set(['portal', 'email', 'phone']);
const FAIL = (status, message) => { throw Object.assign(new Error(message), { status }); };
const requireStep = (condition, message) => { if (!condition) FAIL(409, message); };
const permit = condition => { if (!condition) FAIL(403, 'Ação restrita a um participante autorizado deste caso.'); };
const heirActor = id => 'herdeir' + (id === 'ana' || id === 'lucia' ? 'a-' : 'o-') + id;
const emailFor = actor => actor + '@damlu.example';
const requireVersion = (version, current) => requireStep(version === current, 'A versão mudou. Atualize o caso antes de repetir.');
const stopped = record => ['revoked', 'completed'].includes(record.status);
const caseActions = new Set(['notify', 'claim', 'evidence', 'verify', 'vote', 'review', 'dispute', 'resolve', 'revoke', 'replace', 'advance', 'execute']);
const voteActions = new Set(['vote', 'replace']);
const claimActions = new Set(['claim', 'evidence', 'execute']);
const reviewerActions = new Set(['verify', 'review', 'resolve', 'advance']);
const permitDecision = new Set(['APPROVED', 'REJECTED', 'NEEDS_DOCUMENTS']);

const initial = scenario => ({
  plan: { version: 0, revision: 0, instructions: '', beneficiaries: structuredClone(scenario.beneficiaries), history: [] },
  current: null, past: [], requests: {}
});

const currentReview = (db, claim) => claim.reviewId ? db.reviews[claim.reviewId] : null;

function claimState(db, claim, record, now) {
  if (claim.receipt) return 'executed';
  if (record.status === 'revoked') return 'claim_revoked';
  if (record.status === 'disputed') return 'claim_paused';
  if (!claim.claimedAt) return 'invited';
  if (!claim.verified) return claim.documents.length ? 'verifying' : 'awaiting_evidence';
  if (claim.votes.length < 2) return 'awaiting_guardians';
  const review = currentReview(db, claim);
  if (review?.status !== 'APPROVED') return review?.status ?? 'PENDING_REVIEW';
  return now >= claim.deadline ? 'ready' : 'contestation';
}

function appendEvent(record, info) {
  record.history.push({ id: randomUUID(), ...info });
}

function validateDraft(scenario, input) {
  if (!Array.isArray(input.beneficiaries) || input.beneficiaries.length > scenario.beneficiaries.length + 1 ||
      typeof input.instructions !== 'string' || input.instructions.length > 1000) {
    FAIL(422, 'Informe beneficiários fictícios e instruções de até 1.000 caracteres.');
  }
  const catalog = [...scenario.beneficiaries, scenario.extra];
  const seen = new Set();
  return input.beneficiaries.map(person => {
    const fixture = catalog.find(entry => entry.id === person?.id);
    if (!fixture || seen.has(fixture.id) || !Number.isSafeInteger(person.share) || person.share < 0 || person.share > 100 ||
        typeof person.country !== 'string' || !/^[A-Z]{2}$/.test(person.country)) {
      FAIL(422, 'Use um beneficiário válido, país de duas letras e percentual inteiro de 0 a 100.');
    }
    seen.add(fixture.id);
    return { id: fixture.id, name: fixture.name, minor: fixture.minor, country: person.country, share: person.share };
  });
}

function planEvent(plan, actor, event, at, snapshot) {
  plan.history.push({ actor, event, at, version: plan.version, revision: plan.revision, snapshot });
}

function clearEligibility(claim) {
  claim.votes = [];
  claim.reviewId = null;
  claim.deadline = null;
  claim.round++;
}

export class SuccessionService {
  constructor({ payments, policy = successionPolicy, allowDemoClock = false }) {
    this.payments = payments;
    this.policy = validatePolicy(policy);
    this.allowDemoClock = allowDemoClock;
  }

  roles(session, scenario, record) {
    if (!session) FAIL(401, 'Entre na demonstração.');
    const is = actor => session.email === emailFor(actor);
    const guardian = (record?.guardians ?? GUARDIANS).find(is);
    const beneficiary = [...scenario.beneficiaries, scenario.extra].find(person => is(heirActor(person.id)));
    const derived = this.payments.deriveRole(session.email);
    return {
      owner: is(scenario.holder), structure: is(STRUCTURE), guardian, beneficiary: beneficiary?.id,
      reviewer: derived.reviewDomains.includes('succession'), reviewerId: derived.actorId
    };
  }

  overview(session) {
    return this.payments.store.read().then(db => ({
      scenarios: SCENARIOS.flatMap(scenario => {
        const entry = db.succession[scenario.id] ?? initial(scenario);
        const roles = this.roles(session, scenario, entry.current);
        return roles.owner || roles.structure || roles.guardian || roles.beneficiary || roles.reviewer
          ? [this.project(db, scenario, entry, roles)] : [];
      })
    }));
  }

  project(db, scenario, entry, roles, receipt) {
    const { owner, structure, guardian, reviewer, beneficiary } = roles;
    const operator = Boolean(owner || structure || reviewer);
    const record = entry.current;
    const own = record?.claims.find(claim => claim.id === beneficiary);
    const row = {
      id: scenario.id, label: scenario.label, role: owner ? 'owner' : structure ? 'structure' : reviewer ? 'reviewer' : guardian ? 'guardian' : 'beneficiary',
      actorId: guardian, case: null,
      ...(receipt ? { receipt } : {})
    };
    if (owner || structure) {
      const { version, revision, published, instructions, beneficiaries, history } = entry.plan;
      row.plan = {
        version, revision, published: published?.revision ?? null,
        canPublish: (!record || stopped(record)) && !record?.ledger.length,
        canReport: !!published && (!record || (stopped(record) && record.planRevision !== published.revision))
      };
      if (owner) Object.assign(row.plan, { instructions, beneficiaries, history, catalog: [...scenario.beneficiaries, scenario.extra] });
      row.past = entry.past.map(item => ({ id: item.id, status: item.status, history: item.history, ledger: item.ledger }));
    }
    if (beneficiary) {
      row.past = entry.past.filter(item => item.claims.some(claim => claim.id === beneficiary && claim.claimedAt)).map(item => ({
        id: item.id, status: item.status,
        history: item.history.filter(event => !event.claimId || event.claimId === beneficiary)
      }));
    }
    if (!record || (!operator && !guardian && !own)) return row;
    if (!operator && !guardian && !own?.claimedAt) {
      if (own && record.status === 'open') {
        row.notice = { protocol: own.protocol, issuedAt: own.notice?.at ?? record.reportedAt, contact: 'estrutura-cartorio@damlu.example', channel: own.notice?.channel ?? 'portal' };
        row.case = { id: record.id, version: record.version, claims: [] };
      }
      return row;
    }
    const now = this.payments.clock() + record.offset;
    const visible = operator || guardian ? record.claims : [own];
    row.case = {
      id: record.id, version: record.version, status: record.status,
      planRevision: record.planRevision, ruleVersion: record.policy.version,
      structureCountry: scenario.structureCountry, holderCountry: scenario.holderCountry,
      reportedAt: record.reportedAt,
      ...(operator ? { remainingUnits: record.remaining.units } : {}),
      ...(operator ? { instructions: record.instructions } : {}),
      ...(guardian || reviewer ? { guardians: record.guardians } : {}),
      ...(guardian ? { substitutes: GUARDIAN_POOL.filter(person => !record.guardians.includes(person)) } : {}),
      ...(guardian && record.replacement ? { replacement: record.replacement } : {}),
      ...(reviewer ? { allowDemoClock: this.allowDemoClock } : {}),
      claims: visible.map(claim => ({
        id: claim.id, ...(guardian ? {} : { name: claim.name, country: claim.country, share: claim.share, minor: claim.minor }),
        status: claimState(db, claim, record, now), voteCount: claim.votes.length,
        ...(operator || own === claim ? { contact: {
          channel: claim.notice?.channel ?? 'portal', notifiedAt: claim.notice?.at ?? record.reportedAt,
          acknowledgedAt: claim.claimedAt ?? null, awareness: claim.awareness ?? null
        } } : {}),
        ...(guardian ? { voted: claim.votes.includes(guardian) } : {}),
        documents: guardian ? [] : claim.documents,
        reviewId: guardian ? null : claim.reviewId,
        reviewStatus: currentReview(db, claim)?.status ?? null,
        reviewReason: guardian ? null : currentReview(db, claim)?.history.at(-1)?.reason ?? null,
        opinion: guardian ? { status: claim.opinion.status } : claim.opinion,
        deadline: claim.deadline ? new Date(claim.deadline).toISOString() : null,
        daysLeft: claim.deadline ? Math.max(0, Math.ceil((claim.deadline - now) / 86_400_000)) : null,
        ...(guardian ? {} : { quote: claim.quote, receipt: claim.receipt ?? null })
      })),
      history: record.history.filter(event => operator || (guardian ? ['vote', 'replace'].includes(event.action) : !event.claimId || event.claimId === own.id)),
      ledger: record.ledger.filter(item => operator || (!guardian && item.claimId === own?.id))
    };
    return row;
  }

  async act(session, familyId, action, input, key) {
    const scenario = SCENARIOS.find(item => item.id === familyId);
    if (!scenario) FAIL(404, 'Cenário fictício não encontrado.');
    if (!input || typeof input !== 'object' || Array.isArray(input) || typeof key !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(key)) {
      FAIL(422, 'Informe um comando com chave de idempotência.');
    }
    return this.payments.store.transact(async db => {
      const entry = db.succession[scenario.id] ??= initial(scenario);
      const roles = this.roles(session, scenario, entry.current);
      const requestKey = session.email + ':' + key;
      const fingerprint = JSON.stringify([action, input]);
      const prior = entry.requests[requestKey];
      if (prior) {
        requireStep(prior.fingerprint === fingerprint, 'Chave de idempotência reutilizada com outro conteúdo.');
        return this.project(db, scenario, entry, roles, prior.receipt);
      }
      let receipt;
      if (['save', 'publish', 'unpublish'].includes(action)) {
        permit(roles.owner);
        this.updatePlan(entry, scenario, action, input, scenario.holder);
      } else if (action === 'report') {
        permit(roles.structure);
        this.report(entry, scenario, input);
      } else {
        if (!caseActions.has(action)) FAIL(422, 'Ação de sucessão desconhecida.');
        receipt = await this.updateCase(db, entry, scenario, session, roles, action, input);
      }
      entry.requests[requestKey] = { fingerprint, ...(receipt ? { receipt } : {}) };
      return this.project(db, scenario, entry, this.roles(session, scenario, entry.current), receipt);
    });
  }

  updatePlan(entry, scenario, action, input, actor) {
    const plan = entry.plan;
    requireVersion(input.version, plan.version);
    const at = new Date(this.payments.clock()).toISOString();
    if (action === 'save') {
      plan.beneficiaries = validateDraft(scenario, input);
      plan.instructions = input.instructions.trim();
      plan.version++;
      planEvent(plan, actor, action, at, { beneficiaries: plan.beneficiaries, instructions: plan.instructions });
      return;
    }
    requireStep(!entry.current || stopped(entry.current), 'Revogue o caso em andamento antes de alterar a publicação.');
    requireStep(!entry.current?.ledger.length, 'Uma posição com parcelas executadas não pode ser reaproveitada em outro caso.');
    if (action === 'unpublish') {
      requireStep(plan.published, 'O plano não está publicado.');
      plan.version++;
      planEvent(plan, actor, action, at, plan.published);
      delete plan.published;
      return;
    }
    requireStep(plan.beneficiaries.reduce((sum, person) => sum + person.share, 0) === 100, 'Publique uma divisão que some 100%.');
    plan.version++;
    plan.revision++;
    plan.published = { revision: plan.revision, beneficiaries: structuredClone(plan.beneficiaries.filter(person => person.share > 0)), instructions: plan.instructions };
    planEvent(plan, actor, action, at, plan.published);
  }

  report(entry, scenario, input) {
    requireVersion(input.version, entry.plan.version);
    const published = entry.plan.published;
    requireStep(published, 'O titular precisa publicar um plano antes da comunicação de óbito.');
    if (entry.current?.planRevision === published.revision && entry.current.status !== 'revoked') return;
    if (entry.current) {
      requireStep(stopped(entry.current) && entry.current.planRevision !== published.revision, 'Publique uma nova revisão para abrir outro caso.');
      entry.past.push(entry.current);
    }
    const reportedAt = new Date(this.payments.clock()).toISOString();
    const record = {
      id: randomUUID(), version: 1, status: 'open', planRevision: published.revision, instructions: published.instructions,
      policy: this.policy, reportedAt, offset: 0, guardians: [...GUARDIANS], replacement: null, history: [], ledger: [],
      remaining: { units: scenario.position.units, cents: scenario.position.cents }, claims: []
    };
    const remainder = { ...record.remaining };
    record.claims = published.beneficiaries.map((person, index, people) => {
      const quote = quoteShare(scenario.position, person.share, remainder, index === people.length - 1);
      remainder.units -= quote.units;
      remainder.cents -= quote.grossCents;
      return {
        ...person, protocol: randomUUID(), quote, documents: [], verified: false, votes: [], round: 1,
        opinion: assessClaim(scenario, person, [], record.policy)
      };
    });
    appendEvent(record, {
      at: reportedAt, actor: STRUCTURE, action: 'report', from: 'published', to: 'open',
      planRevision: record.planRevision, ruleVersion: record.policy.version
    });
    entry.current = record;
  }

  async updateCase(db, entry, scenario, session, roles, action, input) {
    const record = entry.current;
    const { owner, guardian, reviewer, beneficiary } = roles;
    if (action === 'notify') permit(roles.structure);
    else if (claimActions.has(action)) permit(beneficiary);
    else if (voteActions.has(action)) permit(guardian);
    else if (reviewerActions.has(action)) permit(reviewer);
    else if (action === 'revoke') permit(owner);
    else permit(owner || (beneficiary && record?.claims.some(claim => claim.id === beneficiary && claim.claimedAt)));
    requireStep(record && !stopped(record), 'O caso não está aberto para esta ação.');
    requireStep(input.caseId === record.id, 'O caso mudou. Consulte o protocolo atual.');
    if (action !== 'revoke' && action !== 'resolve') requireStep(record.status === 'open', 'A revisão humana precisa encerrar a contestação.');
    if (!voteActions.has(action) && action !== 'revoke') requireVersion(input.version, record.version);
    else requireStep(Number.isSafeInteger(input.version) && input.version <= record.version && input.version >= 1, 'Atualize a versão do caso.');
    const target = claimActions.has(action) ? beneficiary : input.claimId;
    const claim = record.claims.find(item => item.id === target);
    if (claimActions.has(action) || ['notify', 'vote', 'verify', 'review'].includes(action)) {
      if (!claim) FAIL(404, 'Requerimento não encontrado.');
    }
    const now = this.payments.clock() + record.offset;
    const at = new Date(now).toISOString();
    const actor = beneficiary && claimActions.has(action) ? heirActor(beneficiary) : guardian && voteActions.has(action) ? guardian
      : reviewer && reviewerActions.has(action) ? roles.reviewerId : owner ? scenario.holder : heirActor(beneficiary);
    const from = claim ? claimState(db, claim, record, now) : record.status;
    let receipt;
    let detail;
    switch (action) {
      case 'notify':
        requireStep(!claim.claimedAt && !claim.receipt, 'O beneficiário já confirmou o contato.');
        if (!NOTICE_CHANNELS.has(input.channel)) FAIL(422, 'Selecione o canal de contato fictício.');
        claim.notice = { channel: input.channel, at };
        detail = claim.notice;
        break;
      case 'claim':
        permit(input.protocol === claim.protocol);
        if (claim.claimedAt) return;
        if (input.awareness !== undefined && !['unaware', 'aware', 'undisclosed'].includes(input.awareness)) {
          FAIL(422, 'Selecione se já conhecia o investimento.');
        }
        claim.claimedAt = at;
        claim.awareness = input.awareness ?? 'undisclosed';
        detail = { channel: claim.notice?.channel ?? 'portal', awareness: claim.awareness };
        claim.ownerWalletId = session.walletId;
        break;
      case 'evidence':
        requireStep(claim.claimedAt && !claim.receipt && currentReview(db, claim)?.status !== 'REJECTED',
          'O requerimento precisa estar habilitado e disponível para receber evidências.');
        if (!Array.isArray(input.documents) || input.documents.length > claim.opinion.required.length ||
            !input.documents.every(document => claim.opinion.required.includes(document))) FAIL(422, 'Selecione as evidências fictícias exigidas.');
        claim.documents = [...new Set(input.documents)].sort();
        claim.opinion = assessClaim(scenario, claim, claim.documents, record.policy);
        claim.verified = false;
        clearEligibility(claim);
        detail = { opinion: claim.opinion, round: claim.round };
        break;
      case 'verify':
        requireStep(claim.claimedAt && !claim.receipt && !claim.verified && BASE_EVIDENCE.every(doc => claim.documents.includes(doc)),
          'Confira as três evidências básicas submetidas pelo beneficiário.');
        claim.verified = true;
        claim.verifiedVersion = record.version + 1;
        break;
      case 'vote':
        requireStep(claim.verified && !claim.receipt && input.version >= claim.verifiedVersion && input.version >= (record.guardianVersion ?? 1),
          'Atualize o caso e aguarde a verificação das evidências.');
        if (claim.votes.includes(guardian)) return;
        claim.votes.push(guardian);
        if (claim.votes.length === 2) {
          const review = await this.payments.createReviewCase({ email: emailFor(heirActor(claim.id)), walletId: claim.ownerWalletId }, {
            domain: 'succession', subjectId: record.id, ruleVersion: String(record.policy.version),
            summary: { claimId: claim.id, round: claim.round, opinion: claim.opinion.status },
            linkedSuccession: record.id
          }, fn => fn(db));
          claim.reviewId = review.id;
        }
        break;
      case 'review': {
        const review = currentReview(db, claim);
        requireStep(review && claim.votes.length >= 2 && !claim.receipt, 'A revisão aguarda o quórum da versão atual.');
        permit(session.walletId !== claim.ownerWalletId && session.email !== emailFor(heirActor(claim.id)) &&
          session.email !== emailFor(scenario.holder));
        if (!permitDecision.has(input.decision) || typeof input.reason !== 'string' || !input.reason.trim()) FAIL(422, 'Informe uma decisão e justificativa.');
        requireStep(input.decision !== 'APPROVED' || claim.opinion.status === 'APPROVED', 'O parecer atual impede aprovação direta.');
        const decision = await this.payments.decideReviewCase(session, review.id, {
          decision: input.decision, expectedVersion: review.version, reason: input.reason
        }, fn => fn(db));
        if (input.decision === 'APPROVED') claim.deadline = now + WINDOW_MS;
        detail = {
          decision: input.decision, reviewId: review.id, round: claim.round,
          reason: decision.review.history.at(-1).reason
        };
        break;
      }
      case 'dispute':
        requireStep(!record.ledger.length || record.claims.some(item => !item.receipt), 'O caso já foi encerrado.');
        record.status = 'disputed';
        break;
      case 'resolve':
        requireStep(record.status === 'disputed', 'O caso não tem contestação aberta.');
        if (typeof input.reason !== 'string' || !input.reason.trim()) FAIL(422, 'Registre a justificativa da revisão.');
        record.status = 'open';
        for (const item of record.claims) if (item.deadline && !item.receipt) item.deadline = now + WINDOW_MS;
        detail = { reason: input.reason.trim().slice(0, 300) };
        break;
      case 'revoke':
        record.status = 'revoked';
        break;
      case 'replace':
        this.replaceGuardians(record, guardian, input);
        detail = { guardian: input.guardian, active: [...record.guardians] };
        break;
      case 'advance': {
        permit(this.allowDemoClock);
        const deadlines = record.claims.filter(item => item.deadline && !item.receipt).map(item => item.deadline);
        const next = Math.max(now, ...deadlines);
        requireStep(next > now, 'O caso não tem prazo fictício a avançar.');
        record.offset += next - now;
        detail = { simulatedTo: new Date(next).toISOString() };
        break;
      }
      case 'execute': {
        requireStep(from === 'ready' && claim.verified && claim.votes.length >= 2 && claim.opinion.status === 'APPROVED' &&
          !claim.minor && !claim.receipt, 'Execução bloqueada por requisitos do caso ou prazo de contestação.');
        if (!['port', 'redeem'].includes(input.choice)) FAIL(422, 'Selecione portabilidade ou resgate.');
        const { units, grossCents, penaltyCents, netCents, currency } = claim.quote;
        requireStep(record.remaining.units >= units && record.remaining.cents >= grossCents, 'A posição simulada não tem saldo suficiente.');
        const redemption = input.choice === 'redeem';
        receipt = {
          id: randomUUID(), claimId: claim.id, choice: input.choice, at, postedAt: new Date(this.payments.clock()).toISOString(), currency,
          units: redemption ? 0 : units, retiredUnits: redemption ? units : 0, grossCents,
          cents: redemption ? netCents : grossCents, penaltyCents: redemption ? penaltyCents : 0
        };
        record.remaining.units -= units;
        record.remaining.cents -= grossCents;
        claim.receipt = receipt;
        record.ledger.push(receipt);
        if (record.claims.every(item => item.receipt)) record.status = 'completed';
        detail = { receiptId: receipt.id, caseStatus: record.status, choice: input.choice };
        break;
      }
    }
    record.version++;
    appendEvent(record, {
      at, actor, action, from, to: claim ? claimState(db, claim, record, now) : record.status,
      ...(claim ? { claimId: claim.id } : {}), planRevision: record.planRevision, ruleVersion: record.policy.version,
      caseVersion: record.version, ...(detail ? { detail } : {})
    });
    return receipt;
  }

  replaceGuardians(record, guardian, { guardian: target, substitute = 'guardiao-4', version }) {
    requireStep(record.guardians.includes(target) && target !== guardian &&
      GUARDIAN_POOL.includes(substitute) && !record.guardians.includes(substitute) &&
      version >= (record.guardianVersion ?? 1), 'A substituição exige dois guardiões ativos diferentes do guardião a substituir.');
    const proposal = record.replacement ??= { target, substitute, votes: [] };
    requireStep(proposal.target === target && (proposal.substitute ?? 'guardiao-4') === substitute, 'Já existe uma proposta de substituição para outro guardião.');
    if (!proposal.votes.includes(guardian)) proposal.votes.push(guardian);
    if (proposal.votes.length < 2) return;
    record.guardians = record.guardians.map(active => active === target ? substitute : active);
    record.guardianVersion = record.version + 1;
    record.replacement = null;
    for (const claim of record.claims) if (!claim.receipt) clearEligibility(claim);
  }
}
