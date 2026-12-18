import 'server-only';
import { createHash, createHmac, randomBytes, randomInt } from 'crypto';
import { cache } from 'react';
import { q, type Query } from './db';
import { secretBytes } from './session';

export type Election = {
  title: string;
  opens_at: Date | null;
  closes_at: Date | null;
  status: 'setup' | 'scheduled' | 'closed' | 'published';
  threshold_pct: number;
  threshold_basis: 'valid' | 'turnout' | 'eligible';
  approvals_required: number;
  published_at: Date | null;
};
export type Phase = 'setup' | 'upcoming' | 'open' | 'closed' | 'published';
export type Position = { id: number; name: string; sort: number };
export type Candidate = { id: number; position_id: number; name: string; manifesto: string; photo_url: string };

async function loadElection(query: Query): Promise<Election> {
  const [e] = await query('select * from election where id = 1');
  return { ...e, threshold_pct: Number(e.threshold_pct), approvals_required: Number(e.approvals_required) };
}
// Outside a transaction, read once per request and share the result across the layout and page.
const cachedElection = cache(() => loadElection(q));
export function getElection(query?: Query): Promise<Election> {
  return query ? loadElection(query) : cachedElection();
}

export function phaseOf(e: Election, now = new Date()): Phase {
  if (e.status === 'setup') return 'setup';
  if (e.status === 'published') return 'published';
  if (e.status === 'closed') return 'closed';
  if (e.opens_at && now < new Date(e.opens_at)) return 'upcoming';
  if (e.closes_at && now >= new Date(e.closes_at)) return 'closed';
  return 'open';
}

async function loadBallotDefinition(query: Query) {
  const [positions, candidates] = await Promise.all([
    query<Position>('select * from positions order by sort, id'),
    // Photos are served from /api/photo, so pages never carry the image data itself.
    query<Candidate>(`select id, position_id, name, manifesto,
       case when photo_data <> '' then '/api/photo/' || id || '?v=' || photo_rev else '' end as photo_url
       from candidates order by id`),
  ]);
  return positions.map((p) => ({ ...p, candidates: candidates.filter((c) => c.position_id === p.id) }));
}
const cachedBallot = cache(() => loadBallotDefinition(q));
export function getBallotDefinition(query?: Query) {
  return query ? loadBallotDefinition(query) : cachedBallot();
}
export type BallotPosition = Awaited<ReturnType<typeof getBallotDefinition>>[number];

/* ---------- Voting codes and receipts ---------- */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const randChars = (n: number) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
export const newVotingCode = () => `VNG-${randChars(4)}-${randChars(4)}`;
export const newReceipt = () => `R-${randChars(5)}-${randChars(5)}`;
export const normalizeCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const hashCode = (code: string) =>
  createHmac('sha256', Buffer.from(secretBytes())).update('voting-code:' + normalizeCode(code)).digest('hex');
export const newBallotId = () => {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

/* ---------- Tamper-evident audit log (hash chain) ---------- */
const auditHash = (prev: string, at: string, actor: string, action: string, details: string) =>
  createHash('sha256').update([prev, at, actor, action, details].join('␞')).digest('hex');

export async function audit(query: Query, actor: string, action: string, details = '') {
  const [last] = await query<{ hash: string }>('select hash from audit_log order by id desc limit 1');
  const prev = last?.hash ?? 'GENESIS';
  const at = new Date().toISOString();
  await query('insert into audit_log (at, actor, action, details, prev_hash, hash) values ($1,$2,$3,$4,$5,$6)', [
    at, actor, action, details, prev, auditHash(prev, at, actor, action, details),
  ]);
}

export async function verifyAuditChain() {
  const rows = await q<{ id: number; at: Date; actor: string; action: string; details: string; prev_hash: string; hash: string }>(
    'select * from audit_log order by id',
  );
  let prev = 'GENESIS';
  for (const r of rows) {
    const at = new Date(r.at).toISOString();
    if (r.prev_hash !== prev || auditHash(prev, at, r.actor, r.action, r.details) !== r.hash) return { ok: false, brokenAt: r.id, rows };
    prev = r.hash;
  }
  return { ok: true, brokenAt: null as number | null, rows };
}

/* ---------- Results ---------- */
export type PositionResult = {
  position: Position;
  kind: 'contested' | 'unopposed' | 'empty';
  candidates: { id: number; name: string; votes: number; pct: number }[];
  abstain: number;
  yes: number;
  no: number;
  approvalPct: number | null;
  denominator: number;
  winner: { id: number; name: string } | null;
  tie: boolean;
  outcome: string;
};

export async function computeResults() {
  const [e, def, [{ eligible, issued }], [{ ballots }], rows] = await Promise.all([
    getElection(),
    getBallotDefinition(),
    q<{ eligible: number; issued: number }>('select count(*)::int as eligible, count(*) filter (where code_issued)::int as issued from voters'),
    q<{ ballots: number }>('select count(*)::int as ballots from receipts'),
    q<{ position_id: number; candidate_id: number | null; choice: string; n: number }>(
    'select position_id, candidate_id, choice, count(*)::int as n from votes group by 1,2,3',
  )]);
  const count = (pid: number, choice: string, cid?: number) =>
    rows.filter((r) => r.position_id === pid && r.choice === choice && (cid === undefined || r.candidate_id === cid)).reduce((a, r) => a + r.n, 0);

  const positions: PositionResult[] = def.map((p) => {
    const abstain = count(p.id, 'abstain');
    const base: PositionResult = {
      position: p, kind: 'empty', candidates: [], abstain, yes: 0, no: 0, approvalPct: null,
      denominator: 0, winner: null, tie: false, outcome: 'No candidates',
    };
    if (p.candidates.length === 0) return base;

    if (p.candidates.length === 1) {
      const c = p.candidates[0];
      const yes = count(p.id, 'yes');
      const no = count(p.id, 'no');
      const denominator = e.threshold_basis === 'valid' ? yes + no : e.threshold_basis === 'turnout' ? ballots : eligible;
      const approvalPct = denominator > 0 ? (yes / denominator) * 100 : 0;
      const elected = denominator > 0 && approvalPct >= e.threshold_pct;
      return {
        ...base, kind: 'unopposed', yes, no, approvalPct, denominator,
        candidates: [{ id: c.id, name: c.name, votes: yes, pct: approvalPct }],
        winner: elected ? { id: c.id, name: c.name } : null,
        outcome: elected
          ? `Elected: ${approvalPct.toFixed(1)}% approval meets the ${e.threshold_pct}% threshold`
          : `Not elected: ${approvalPct.toFixed(1)}% approval is below the ${e.threshold_pct}% threshold`,
      };
    }

    const valid = p.candidates.reduce((a, c) => a + count(p.id, 'candidate', c.id), 0);
    const list = p.candidates
      .map((c) => {
        const votes = count(p.id, 'candidate', c.id);
        return { id: c.id, name: c.name, votes, pct: valid ? (votes / valid) * 100 : 0 };
      })
      .sort((a, b) => b.votes - a.votes);
    const top = list[0];
    const tie = list.length > 1 && list[1].votes === top.votes;
    return {
      ...base, kind: 'contested', candidates: list, denominator: valid, tie,
      winner: !tie && top.votes > 0 ? { id: top.id, name: top.name } : null,
      outcome: top.votes === 0 ? 'No votes cast' : tie
        ? `Tie between ${list.filter((c) => c.votes === top.votes).map((c) => c.name).join(' and ')}: FIEC to resolve under the election rules`
        : `Elected: ${top.name} with ${top.votes} vote${top.votes === 1 ? '' : 's'}`,
    };
  });

  return { election: e, eligible, ballots, issued, turnoutPct: eligible ? (ballots / eligible) * 100 : 0, positions };
}

/* ---------- Formatting ---------- */
export const TZ = 'Africa/Lagos';
export const fmt = (d: Date | string | null) =>
  d ? new Date(d).toLocaleString('en-GB', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' }) + ' WAT' : 'not set';
/** Value for <input type="datetime-local"> in Lagos time (UTC+1, no daylight saving). */
export const toLocalInput = (d: Date | string | null) =>
  d ? new Date(new Date(d).getTime() + 3600_000).toISOString().slice(0, 16) : '';
export const fromLocalInput = (v: string) => (v ? new Date(`${v}:00+01:00`) : null);
export const basisLabel: Record<Election['threshold_basis'], string> = {
  valid: 'Yes votes ÷ (Yes + No) votes for that position',
  turnout: 'Yes votes ÷ all ballots cast',
  eligible: 'Yes votes ÷ all eligible voters on the roll',
};
