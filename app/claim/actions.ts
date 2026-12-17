'use server';
import { tx } from '@/lib/db';
import { getElection, hashCode, newVotingCode, phaseOf } from '@/lib/election';
import { getSession } from '@/lib/session';

export type ClaimState = { code?: string; error?: string };

export async function claimCode(_: ClaimState, fd: FormData): Promise<ClaimState> {
  if (fd.get('confirm') !== 'on') return { error: 'Please tick the box to confirm you are ready to save your code.' };
  const s = await getSession();
  if (!s) return { error: 'Your sign-in has expired. Please sign in again.' };

  const result = await tx(async (query) => {
    const e = await getElection(query);
    if (phaseOf(e) !== 'open') return { error: 'Voting is not open right now.' };
    const marked = await query('update voters set code_issued = true where email = $1 and code_issued = false returning email', [s.email]);
    if (marked.length === 0) return { error: 'A voting code has already been issued for this account, or you are not on the voter roll.' };
    const code = newVotingCode();
    // The code is stored only as a keyed hash, in a table with no voter link.
    await query('insert into tokens (code_hash) values ($1)', [hashCode(code)]);
    return { code };
  });

  // The voter is signed out by the client as soon as they continue to the ballot (see ClaimForm).
  // Doing it here would refresh the page and hide the code before it is seen.
  return result;
}
