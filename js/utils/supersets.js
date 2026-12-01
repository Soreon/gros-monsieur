/**
 * supersets.js — Super-séries : exercices enchaînés sans repos entre eux.
 * Gros Monsieur PWA
 *
 * Module PUR (ni DOM, ni base), partagé par l'écran de séance, l'historique
 * et les routines.
 *
 * ── Modèle ──────────────────────────────────────────────────────────────────
 * Un bloc d'exercice (séance, séance enregistrée, routine) peut porter un
 * `supersetId` (chaîne). Une super-série est une suite CONTIGUË d'au moins
 * deux blocs au même `supersetId`. Un identifiant isolé, ou des blocs séparés
 * par un autre exercice, ne forment pas de super-série : normalizeSupersets()
 * remet la liste d'aplomb après un déplacement ou une suppression.
 *
 * Comme dans Strong, le repos ne part qu'après le dernier exercice de la
 * super-série (voir nextInSuperset).
 *
 * ── API ─────────────────────────────────────────────────────────────────────
 *   supersetGroups(blocks) → (Info|null)[]   une entrée par bloc :
 *       { id, letter ('A', 'B'…), index (rang dans la super-série, 0…),
 *         size, first, last }
 *   normalizeSupersets(blocks) → blocks      (modifie la liste) identifiants
 *       isolés retirés, une super-série coupée en deux reçoit un second id
 *   nextInSuperset(blocks, i) → number       indice du bloc suivant de la même
 *       super-série, -1 si `i` est le dernier (ou hors super-série)
 *   linkSuperset(blocks, i, j, newId) → number  joint le bloc j à la
 *       super-série du bloc i (créée au besoin, id `newId`) et le place juste
 *       après elle ; renvoie le nouvel indice du bloc j
 *   unlinkSuperset(blocks, i) → number       sort le bloc i de sa super-série
 *       (placé juste après, pour que les autres restent contiguës) ; renvoie
 *       son nouvel indice
 *   isLinkedToNext(blocks, i) → boolean      i et i + 1 dans la même super-série
 *   toggleSupersetLink(blocks, i, newId)     lie / délie i et i + 1 (éditeur de
 *       routine)
 *   supersetSignature(blocks) → string       « |A|A||B|B| » : la forme des
 *       super-séries, indépendante des identifiants (comparaison séance /
 *       routine)
 */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const idOf = (block) => (typeof block?.supersetId === 'string' && block.supersetId) || null;

/**
 * Super-séries de la liste, bloc par bloc.
 * @param {object[]} blocks
 * @returns {({id: string, letter: string, index: number, size: number, first: boolean, last: boolean}|null)[]}
 */
export function supersetGroups(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  const out = list.map(() => null);
  let groupNo = 0;
  let i = 0;
  while (i < list.length) {
    const id = idOf(list[i]);
    let j = i + 1;
    if (id) while (j < list.length && idOf(list[j]) === id) j++;
    const size = j - i;
    if (id && size >= 2) {
      const letter = LETTERS[groupNo % LETTERS.length];
      groupNo++;
      for (let k = i; k < j; k++) {
        out[k] = { id, letter, index: k - i, size, first: k === i, last: k === j - 1 };
      }
    }
    i = j;
  }
  return out;
}

/**
 * Remet les super-séries d'aplomb (modifie la liste) : un identifiant qui ne
 * forme pas une suite d'au moins deux blocs est retiré ; un même identifiant
 * présent dans deux suites séparées garde la première, la seconde en reçoit
 * un nouveau (`makeId`).
 * @param {object[]} blocks
 * @param {() => string} [makeId]
 * @returns {object[]} la même liste
 */
export function normalizeSupersets(blocks, makeId = defaultId) {
  if (!Array.isArray(blocks)) return blocks;
  const seen = new Set();
  let i = 0;
  while (i < blocks.length) {
    const id = idOf(blocks[i]);
    let j = i + 1;
    if (id) while (j < blocks.length && idOf(blocks[j]) === id) j++;
    if (id) {
      if (j - i < 2) {
        delete blocks[i].supersetId;
      } else if (seen.has(id)) {
        const fresh = makeId();
        for (let k = i; k < j; k++) blocks[k].supersetId = fresh;
      } else {
        seen.add(id);
      }
    } else if (blocks[i] && 'supersetId' in blocks[i]) {
      delete blocks[i].supersetId;   // valeur vide ou invalide
    }
    i = j;
  }
  return blocks;
}

/**
 * Bloc suivant de la même super-série.
 * @param {object[]} blocks
 * @param {number} i
 * @returns {number} indice, ou -1
 */
export function nextInSuperset(blocks, i) {
  const info = supersetGroups(blocks)[i];
  return info && !info.last ? i + 1 : -1;
}

/**
 * Joint le bloc `j` à la super-série du bloc `i` (créée avec `newId` si le
 * bloc `i` n'en a pas) et le place juste après le dernier de ses membres.
 * Si `j` était déjà dans une autre super-série, il la quitte.
 * @returns {number} nouvel indice du bloc j (-1 si rien n'a été fait)
 */
export function linkSuperset(blocks, i, j, newId = defaultId()) {
  if (!Array.isArray(blocks) || i === j || !blocks[i] || !blocks[j]) return -1;
  const groups = supersetGroups(blocks);
  const target = blocks[i];
  const moved = blocks[j];
  const id = groups[i]?.id ?? newId;
  target.supersetId = id;

  // Le bloc j quitte sa place (et son ancienne super-série)
  blocks.splice(j, 1);
  moved.supersetId = id;

  // Dernier membre de la super-série de i, après le retrait de j
  let end = blocks.indexOf(target);
  while (end + 1 < blocks.length && idOf(blocks[end + 1]) === id) end++;
  blocks.splice(end + 1, 0, moved);
  normalizeSupersets(blocks);
  return blocks.indexOf(moved);
}

/**
 * Sort le bloc `i` de sa super-série ; s'il en reste au moins deux autres, il
 * est placé juste après eux pour qu'ils restent contigus (une super-série de
 * deux disparaît, sans rien déplacer).
 * @returns {number} nouvel indice du bloc
 */
export function unlinkSuperset(blocks, i) {
  if (!Array.isArray(blocks) || !blocks[i]) return -1;
  const block = blocks[i];
  const info = supersetGroups(blocks)[i];
  delete block.supersetId;
  if (info && info.size > 2 && !info.last) {
    const end = i + (info.size - 1 - info.index);   // dernier membre
    blocks.splice(i, 1);
    blocks.splice(end, 0, block);
  }
  normalizeSupersets(blocks);
  return blocks.indexOf(block);
}

/**
 * Les blocs `i` et `i + 1` sont-ils enchaînés (même super-série) ?
 * @returns {boolean}
 */
export function isLinkedToNext(blocks, i) {
  const groups = supersetGroups(blocks);
  return !!(groups[i] && groups[i + 1] && groups[i].id === groups[i + 1].id);
}

/**
 * Lie ou délie les blocs voisins `i` et `i + 1` (éditeur de routine : un
 * maillon entre deux lignes). Délier coupe la super-série en deux à cet
 * endroit ; lier fusionne au besoin deux super-séries voisines.
 * @returns {object[]} la même liste
 */
export function toggleSupersetLink(blocks, i, newId = defaultId()) {
  if (!Array.isArray(blocks) || !blocks[i] || !blocks[i + 1]) return blocks;
  if (isLinkedToNext(blocks, i)) {
    const id = blocks[i].supersetId;
    const fresh = newId;
    for (let k = i + 1; k < blocks.length && idOf(blocks[k]) === id; k++) blocks[k].supersetId = fresh;
  } else {
    const id = idOf(blocks[i]) ?? idOf(blocks[i + 1]) ?? newId;
    const old = idOf(blocks[i + 1]);
    blocks[i].supersetId = id;
    // La super-série du bloc suivant (s'il en a une) rejoint celle-ci
    for (let k = i + 1; k < blocks.length && (k === i + 1 || (old && idOf(blocks[k]) === old)); k++) {
      blocks[k].supersetId = id;
    }
  }
  return normalizeSupersets(blocks);
}

/**
 * Forme des super-séries, sans les identifiants : une lettre par bloc d'une
 * super-série (A, B… dans l'ordre), rien pour les autres.
 * @param {object[]} blocks
 * @returns {string}
 */
export function supersetSignature(blocks) {
  return supersetGroups(blocks).map((g) => g?.letter ?? '').join('|');
}

function defaultId() {
  return 'ss_' + Math.random().toString(36).slice(2, 10);
}
