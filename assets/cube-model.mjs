// Each cubie keeps its original stickers. Legal moves rotate its grid position
// and its three local basis vectors together, using exact integer quarter turns.
export function solvedCube() {
  const pieces = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x || y || z) {
          pieces.push({
            position: [x, y, z],
            basis: [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
          });
        }
      }
    }
  }
  return pieces;
}

function quarterTurn(vector, axis, direction) {
  const next = vector.slice();
  const u = (axis + 1) % 3;
  const v = (axis + 2) % 3;
  next[u] = -direction * vector[v];
  next[v] = direction * vector[u];
  return next;
}

export function turn(pieces, { axis, layer, direction }) {
  for (const piece of pieces) {
    if (piece.position[axis] !== layer) continue;
    piece.position = quarterTurn(piece.position, axis, direction);
    piece.basis = piece.basis.map(vector => quarterTurn(vector, axis, direction));
  }
}

export function scramble() {
  const moves = [];
  while (moves.length < 16) {
    const axis = Math.floor(Math.random() * 3);
    // Alternate axes to avoid neighboring turns that cancel or merely commute.
    if (axis === moves.at(-1)?.axis) continue;
    const sign = () => Math.random() < 0.5 ? -1 : 1;
    moves.push({ axis, layer: sign(), direction: sign() });
  }
  return moves;
}

export function undoSequence(moves) {
  return moves.slice().reverse().map(move => ({ ...move, direction: -move.direction }));
}
