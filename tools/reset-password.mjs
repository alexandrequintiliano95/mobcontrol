// Gives a forgotten-password account a new password. It prints the Redis commands to paste into the Upstash console
// (Data Browser > CLI): nothing is changed by running it.
//   node tools/reset-password.mjs <usuário> <senha nova>
import { cleanUsername, passwordFields, LOGIN } from '../api/_account.js';

export async function resetCommands(username, password) {
  const name = cleanUsername(username);
  if (!name) throw new Error('Usuário inválido (3 a 20 letras, números, espaço, _ . -).');
  if (typeof password !== 'string' || password.length < LOGIN.minPassword) throw new Error(`A senha precisa de pelo menos ${LOGIN.minPassword} caracteres.`);
  const key = name.toLowerCase();
  const { salt, hash } = await passwordFields(password);
  // HEXISTS first: if it answers 0 the account does not exist (do not run the rest, it would create a broken one).
  return [`HEXISTS account:${key} id`, `HSET account:${key} salt ${salt} hash ${hash}`, `DEL fails:${key}`];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [username, password] = process.argv.slice(2);
  try {
    const cmds = await resetCommands(username, password);
    console.log('Cole no CLI do Upstash, um por vez. Se o primeiro responder 0, essa conta não existe: pare aí.\n');
    console.log(cmds.join('\n'));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
