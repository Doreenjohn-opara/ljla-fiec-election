'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { q, tx, type Query } from '@/lib/db';
import { audit, fmt, fromLocalInput, getBallotDefinition, getElection, phaseOf } from '@/lib/election';
import { allowedDomain, isAllowedEmail, requireOfficer } from '@/lib/session';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const back = (path: string, msg: string, kind: 'err' | 'ok' = 'err'): never => redirect(`${path}?${kind}=${encodeURIComponent(msg)}`);

async function officerInSetup(path: string) {
  const a = await requireOfficer();
  const e = await getElection();
  if (e.status !== 'setup') back(path, 'The election is locked. Ask a second officer to return it to setup (only possible before any codes are issued).');
  return a;
}

/* ---------- Election settings ---------- */
export async function saveSettings(fd: FormData) {
  const a = await officerInSetup('/admin/setup');
  const title = str(fd, 'title') || 'LJLA Vanguards Class Election';
  const opens = fromLocalInput(str(fd, 'opens_at'));
  const closes = fromLocalInput(str(fd, 'closes_at'));
  const pct = Number(str(fd, 'threshold_pct'));
  const basis = str(fd, 'threshold_basis');
  const approvals = Number(str(fd, 'approvals_required'));
  if (opens && closes && closes <= opens) back('/admin/setup', 'Closing time must be after opening time.');
  if (!(pct > 0 && pct <= 100)) back('/admin/setup', 'The threshold must be a percentage between 1 and 100.');
  if (!['valid', 'turnout', 'eligible'].includes(basis)) back('/admin/setup', 'Choose how the threshold is calculated.');
  if (![1, 2].includes(approvals)) back('/admin/setup', 'Approvals must be 1 or 2.');
  await tx(async (query) => {
    await query(
      'update election set title=$1, opens_at=$2, closes_at=$3, threshold_pct=$4, threshold_basis=$5, approvals_required=$6 where id=1',
      [title, opens, closes, pct, basis, approvals],
    );
    await audit(query, a.email, 'settings.update',
      `title="${title}"; opens=${fmt(opens)}; closes=${fmt(closes)}; unopposed threshold=${pct}% (${basis}); approvals required=${approvals}`);
  });
  revalidatePath('/', 'layout');
  back('/admin/setup', 'Settings saved.', 'ok');
}

/* ---------- Positions and candidates ---------- */
export async function addPosition(fd: FormData) {
  const a = await officerInSetup('/admin/setup');
  const name = str(fd, 'name');
  if (!name) back('/admin/setup', 'Enter a position name.');
  await tx(async (query) => {
    const [{ n }] = await query<{ n: number }>('select coalesce(max(sort), 0)::int + 1 as n from positions');
    await query('insert into positions (name, sort) values ($1, $2)', [name, n]);
    await audit(query, a.email, 'position.add', name);
  });
  back('/admin/setup', `Added ${name}.`, 'ok');
}

export async function deletePosition(fd: FormData) {
  const a = await officerInSetup('/admin/setup');
  const id = Number(str(fd, 'id'));
  await tx(async (query) => {
    const [p] = await query<{ name: string }>('delete from positions where id=$1 returning name', [id]);
    if (p) await audit(query, a.email, 'position.delete', p.name);
  });
  back('/admin/setup', 'Position removed.', 'ok');
}

export async function movePosition(fd: FormData) {
  await officerInSetup('/admin/setup');
  const id = Number(str(fd, 'id'));
  const dir = str(fd, 'dir') === 'up' ? -1 : 1;
  await tx(async (query) => {
    const list = await query<{ id: number }>('select id from positions order by sort, id');
    const i = list.findIndex((p) => p.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (let k = 0; k < list.length; k++) await query('update positions set sort=$1 where id=$2', [k + 1, list[k].id]);
  });
  revalidatePath('/admin/setup');
}

export async function saveCandidate(fd: FormData) {
  const a = await officerInSetup('/admin/setup');
  const id = Number(str(fd, 'id')) || null;
  const position_id = Number(str(fd, 'position_id'));
  const name = str(fd, 'name');
  const manifesto = str(fd, 'manifesto').slice(0, 2000);
  const photo = str(fd, 'photo_data');
  const removePhoto = str(fd, 'photo_remove') === '1';
  if (!name) back('/admin/setup', 'Enter the candidate’s name.');
  // The browser crops and shrinks photos to a 320px JPEG before upload; reject anything else.
  if (photo && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 400_000)) {
    back('/admin/setup', 'That photo could not be used. Please choose another image.');
  }
  await tx(async (query) => {
    if (id) {
      await query('update candidates set name=$1, manifesto=$2 where id=$3', [name, manifesto, id]);
      if (photo || removePhoto) {
        await query('update candidates set photo_data=$1, photo_rev=photo_rev+1 where id=$2', [removePhoto ? '' : photo, id]);
      }
      await audit(query, a.email, 'candidate.update', name + (photo ? ' (new photo)' : removePhoto ? ' (photo removed)' : ''));
    } else {
      const [p] = await query<{ name: string }>('select name from positions where id=$1', [position_id]);
      if (!p) return;
      await query('insert into candidates (position_id, name, manifesto, photo_data, photo_rev) values ($1,$2,$3,$4,1)', [position_id, name, manifesto, photo]);
      await audit(query, a.email, 'candidate.add', `${name} for ${p.name}${photo ? ' (with photo)' : ''}`);
    }
  });
  back('/admin/setup', `Saved ${name}.`, 'ok');
}

export async function deleteCandidate(fd: FormData) {
  const a = await officerInSetup('/admin/setup');
  const id = Number(str(fd, 'id'));
  await tx(async (query) => {
    const [c] = await query<{ name: string }>('delete from candidates where id=$1 returning name', [id]);
    if (c) await audit(query, a.email, 'candidate.delete', c.name);
  });
  back('/admin/setup', 'Candidate removed.', 'ok');
}

/* ---------- Voter roll ---------- */
export async function importVoters(fd: FormData) {
  const a = await officerInSetup('/admin/voters');
  const text = str(fd, 'csv');
  const rows: { email: string; name: string }[] = [];
  const bad: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ''));
    const emailIdx = cells.findIndex((c) => c.includes('@'));
    if (emailIdx < 0) { if (!/email/i.test(line)) bad.push(line); continue; } // skip header rows
    const email = cells[emailIdx].toLowerCase();
    if (!isAllowedEmail(email)) { bad.push(email); continue; }
    rows.push({ email, name: cells.filter((_, i) => i !== emailIdx).join(' ').trim() });
  }
  if (!rows.length) back('/admin/voters', `No valid @${allowedDomain()} emails found.`);
  let added = 0;
  await tx(async (query) => {
    for (const r of rows) {
      const ins = await query('insert into voters (email, full_name) values ($1,$2) on conflict (email) do update set full_name = excluded.full_name returning (xmax = 0) as inserted', [r.email, r.name]);
      if (ins[0]?.inserted) added++;
    }
    await audit(query, a.email, 'voters.import', `${added} added, ${rows.length - added} updated${bad.length ? `, ${bad.length} rejected` : ''}`);
  });
  back('/admin/voters', `${added} voter(s) added, ${rows.length - added} updated.${bad.length ? ` Rejected (not @${allowedDomain()}): ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? '…' : ''}` : ''}`, bad.length ? 'err' : 'ok');
}

export async function removeVoter(fd: FormData) {
  const a = await officerInSetup('/admin/voters');
  const email = str(fd, 'email');
  await tx(async (query) => {
    const r = await query('delete from voters where email=$1 returning email', [email]);
    if (r.length) await audit(query, a.email, 'voters.remove', email);
  });
  back('/admin/voters', `Removed ${email}.`, 'ok');
}

/* ---------- Team ---------- */
export async function addAdmin(fd: FormData) {
  const a = await requireOfficer();
  const email = str(fd, 'email').toLowerCase();
  const role = str(fd, 'role');
  if (!isAllowedEmail(email)) back('/admin/team', `Use an @${allowedDomain()} address.`);
  if (!['officer', 'observer'].includes(role)) back('/admin/team', 'Choose a role.');
  await tx(async (query) => {
    await query('insert into admins (email, role, added_by) values ($1,$2,$3) on conflict (email) do update set role = excluded.role', [email, role, a.email]);
    await audit(query, a.email, 'team.add', `${email} as ${role}`);
  });
  back('/admin/team', `${email} is now an ${role}.`, 'ok');
}

export async function removeAdmin(fd: FormData) {
  const a = await requireOfficer();
  const email = str(fd, 'email');
  if (email === a.email) back('/admin/team', 'You can’t remove yourself.');
  await tx(async (query) => {
    const r = await query('delete from admins where email=$1 returning email', [email]);
    if (r.length) await audit(query, a.email, 'team.remove', email);
  });
  back('/admin/team', `Removed ${email}.`, 'ok');
}

/* ---------- Lifecycle actions (two-officer rule) ---------- */
import { actionLabels, type LifecycleAction } from '@/lib/actions-meta';

async function readinessProblems(query: Query) {
  const e = await getElection(query);
  const problems: string[] = [];
  if (!e.opens_at || !e.closes_at) problems.push('Set the opening and closing times.');
  else if (new Date(e.closes_at) <= new Date()) problems.push('The closing time is in the past.');
  const def = await getBallotDefinition(query);
  if (!def.length) problems.push('Add at least one position.');
  for (const p of def) if (!p.candidates.length) problems.push(`${p.name} has no candidates.`);
  const [{ n }] = await query<{ n: number }>('select count(*)::int as n from voters');
  if (!n) problems.push('Import the voter roll.');
  return problems;
}

async function execute(query: Query, action: LifecycleAction, payload: string, actors: string) {
  const e = await getElection(query);
  const phase = phaseOf(e);
  switch (action) {
    case 'schedule': {
      if (e.status !== 'setup') throw new Error('Already scheduled.');
      const problems = await readinessProblems(query);
      if (problems.length) throw new Error(problems.join(' '));
      await query("update election set status='scheduled' where id=1");
      await audit(query, actors, 'election.schedule', `Ballot locked. Voting ${fmt(e.opens_at)} to ${fmt(e.closes_at)}`);
      return;
    }
    case 'unschedule': {
      const [{ n }] = await query<{ n: number }>('select count(*)::int as n from tokens');
      if (phase !== 'upcoming' || n > 0) throw new Error('Only possible before voting opens.');
      await query("update election set status='setup' where id=1");
      await audit(query, actors, 'election.unschedule', 'Returned to setup');
      return;
    }
    case 'extend': {
      const when = new Date(payload);
      if (!['upcoming', 'open'].includes(phase)) throw new Error('Voting has already closed.');
      if (!(when > new Date()) || (e.opens_at && when <= new Date(e.opens_at))) throw new Error('The new closing time must be in the future and after opening.');
      await query('update election set closes_at=$1 where id=1', [when]);
      await audit(query, actors, 'election.closing_time', `Closing time changed from ${fmt(e.closes_at)} to ${fmt(when)}`);
      return;
    }
    case 'close': {
      if (phase !== 'open') throw new Error('Voting is not open.');
      await query("update election set status='closed', closes_at=now() where id=1");
      await audit(query, actors, 'election.close_early', 'Voting closed early');
      return;
    }
    case 'publish': {
      if (phase !== 'closed') throw new Error('Results can only be published after voting closes.');
      const [{ n }] = await query<{ n: number }>('select count(*)::int as n from receipts');
      await query("update election set status='published', published_at=now() where id=1");
      await audit(query, actors, 'results.publish', `${n} ballots`);
      return;
    }
    case 'reset_votes':
    case 'reset_all': {
      if (phase === 'open') throw new Error('Close voting before resetting.');
      const [{ n }] = await query<{ n: number }>('select count(*)::int as n from receipts');
      await query('delete from votes');
      await query('delete from receipts');
      await query('delete from tokens');
      await query('update voters set code_issued = false');
      await query("update pending_actions set status='cancelled' where status='pending'");
      if (action === 'reset_all') {
        await query('delete from candidates');
        await query('delete from positions');
        await query('delete from voters');
        await query("update election set status='setup', published_at=null, opens_at=null, closes_at=null, title='LJLA Vanguards Class Election', threshold_pct=50, threshold_basis='valid' where id=1");
        await audit(query, actors, 'election.reset_all', `Full reset: ballot, voter roll, settings and ${n} ballot(s) cleared. Team and audit log kept.`);
      } else {
        await query("update election set status='setup', published_at=null where id=1");
        await audit(query, actors, 'election.reset_votes', `${n} ballot(s) and all voting codes cleared. Ballot, voter roll and settings kept; election unlocked.`);
      }
      return;
    }
  }
}

export async function requestAction(fd: FormData) {
  const a = await requireOfficer();
  const action = str(fd, 'action') as LifecycleAction;
  if (!(action in actionLabels)) back('/admin', 'Unknown action.');
  if (action.startsWith('reset') && str(fd, 'confirm') !== 'RESET') back('/admin', 'Type RESET in capitals to confirm.');
  let payload = '';
  if (action === 'extend') {
    const d = fromLocalInput(str(fd, 'closes_at'));
    if (!d) back('/admin', 'Pick the new closing time.');
    payload = d!.toISOString();
  }
  const e = await getElection();
  let msg = '';
  try {
    await tx(async (query) => {
      if (e.approvals_required <= 1) {
        await execute(query, action, payload, a.email);
        msg = `Done: ${actionLabels[action]}.`;
        return;
      }
      if (action === 'schedule') {
        const problems = await readinessProblems(query);
        if (problems.length) throw new Error(problems.join(' '));
      }
      const open = await query('select id from pending_actions where status=$1 and action=$2', ['pending', action]);
      if (open.length) throw new Error('This action is already waiting for approval.');
      await query('insert into pending_actions (action, payload, requested_by) values ($1,$2,$3)', [action, payload, a.email]);
      await audit(query, a.email, 'approval.request', actionLabels[action] + (payload ? ` → ${fmt(payload)}` : ''));
      msg = 'Requested. A second FIEC officer must now approve it.';
    });
  } catch (err) {
    back('/admin', (err as Error).message);
  }
  revalidatePath('/', 'layout');
  back('/admin', msg, 'ok');
}

export async function approveAction(fd: FormData) {
  const a = await requireOfficer();
  const id = Number(str(fd, 'id'));
  let msg = '';
  try {
    await tx(async (query) => {
      const [p] = await query<{ action: LifecycleAction; payload: string; requested_by: string }>(
        "select * from pending_actions where id=$1 and status='pending' for update", [id]);
      if (!p) throw new Error('That request is no longer pending.');
      if (p.requested_by === a.email) throw new Error('A different officer must approve your request.');
      await execute(query, p.action, p.payload, `${p.requested_by} + ${a.email}`);
      await query("update pending_actions set status='done' where id=$1", [id]);
      msg = `Approved: ${actionLabels[p.action]}.`;
    });
  } catch (err) {
    back('/admin', (err as Error).message);
  }
  revalidatePath('/', 'layout');
  back('/admin', msg, 'ok');
}

export async function cancelAction(fd: FormData) {
  const a = await requireOfficer();
  const id = Number(str(fd, 'id'));
  await tx(async (query) => {
    const [p] = await query<{ action: LifecycleAction }>("update pending_actions set status='cancelled' where id=$1 and status='pending' returning action", [id]);
    if (p) await audit(query, a.email, 'approval.cancel', actionLabels[p.action]);
  });
  back('/admin', 'Request cancelled.', 'ok');
}

