// Renames an account, keeping its progress, ranking places and password. It prints the Redis commands to paste into
// the Upstash console (Data Browser > CLI): nothing is changed by running it.
//   node tools/rename-account.mjs "<usuário atual>" "<usuário novo>"
// After that the player logs out and in again on every device (the session keeps the old name until then).
import { cleanUsername } from '../api/_account.js';

const quote = (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

export function renameCommands(current, next) {
  const from = cleanUsername(current), to = cleanUsername(next);
  if (!from) throw new Error('Usuário atual inválido.');
  if (!to) throw new Error('Usuário novo inválido (3 a 20 letras, números, espaço, _ . -).');
  const oldKey = `account:${from.toLowerCase()}`, newKey = `account:${to.toLowerCase()}`;
  const steps = [`HGET ${quote(oldKey)} id`];
  // Same name in another case: only the shown name changes.
  if (oldKey !== newKey) steps.push(`RENAMENX ${quote(oldKey)} ${quote(newKey)}`);
  steps.push(`HSET ${quote(newKey)} name ${quote(to)}`, `HSET rank:names <ID> ${quote(to)}`);
  return steps;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [current, next] = process.argv.slice(2);
  try {
    const cmds = renameCommands(current, next);
    console.log('Cole no CLI do Upstash, um por vez.');
    console.log('- O 1º mostra o id da conta. Se responder nil, o usuário atual não existe: pare aí.');
    if (cmds.length === 4) console.log('- O 2º precisa responder 1. Se responder 0, o nome novo já é de outra conta: pare aí.');
    console.log('- No último, troque <ID> pelo id que o 1º mostrou.\n');
    console.log(cmds.join('\n'));
    console.log('\nDepois, saia do login e entre de novo com o nome novo em todos os aparelhos.');
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
