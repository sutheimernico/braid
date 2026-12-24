// Batched interpreter for the braid language (see lang.py for the reference semantics)
// plus the brute-force enumerator used as a baseline.
#include <stdint.h>
#include <string.h>

enum { N0,N1,N2,N3,N4,N5,N10, DUP,SWAP,OVER,DROP, ADD,SUB,MUL,DIV,MOD,LO,HI, LT,GT,EQ,
       KEEP,REV,SORT,UNIQ,TAKE,SKIP,JOIN, SUM,PROD,MAXW,MINW,LEN,HEAD,LAST,
       SCANP,SCANHI,DELTA,IOTA,BOX,AT, N_WORDS };
enum { MAX_STACK = 6, MAX_LIST = 16, MAX_MID = 9999, MAX_OUT = 99, MAX_OUT_LEN = 8, IN_W = 6 };
enum { OUT_INT = -1, OUT_FAIL = -2 };

typedef struct { int n; int v[MAX_LIST]; } Val;           // n == -1: scalar in v[0]
typedef struct { int sp; Val s[MAX_STACK + 1]; } Stack;

static inline int bad(int x) { return x > MAX_MID || x < -MAX_MID; }

static inline int scalar(int op, int a, int b, int *r) {
  switch (op) {
    case ADD: *r = a + b; break;
    case SUB: *r = a - b; break;
    case MUL: *r = a * b; break;
    case DIV: if (!b) return 0; *r = a / b; if ((a % b) && ((a < 0) != (b < 0))) (*r)--; break;
    case MOD: if (!b) return 0; *r = a % b; if (*r && ((*r < 0) != (b < 0))) *r += b; break;
    case LO: *r = a < b ? a : b; break;
    case HI: *r = a > b ? a : b; break;
    case LT: *r = a < b; break;
    case GT: *r = a > b; break;
    default: *r = a == b;
  }
  return !bad(*r);
}

static int step(Stack *st, int op) {
  static const int NUM[] = {0, 1, 2, 3, 4, 5, 10};
  Val *s = st->s;
  int sp = st->sp;
  if (op <= N10) {
    if (sp >= MAX_STACK) return 0;
    s[sp].n = -1; s[sp].v[0] = NUM[op]; st->sp = sp + 1;
    return 1;
  }
  if (sp < 1) return 0;
  Val *a = &s[sp - 1];
  switch (op) {
    case DUP: if (sp >= MAX_STACK) return 0; s[sp] = *a; st->sp++; return 1;
    case DROP: st->sp--; return 1;
    case SWAP: { if (sp < 2) return 0; Val t = *a; *a = s[sp - 2]; s[sp - 2] = t; return 1; }
    case OVER: if (sp < 2 || sp >= MAX_STACK) return 0; s[sp] = s[sp - 2]; st->sp++; return 1;
    case IOTA: { if (a->n != -1) return 0; int n = a->v[0]; if (n < 0 || n > MAX_LIST) return 0;
                 a->n = n; for (int i = 0; i < n; i++) a->v[i] = i; return 1; }
    case BOX: if (a->n != -1) return 0; a->n = 1; return 1;
  }
  if ((op >= ADD && op <= EQ) || op == KEEP || op == TAKE || op == SKIP || op == JOIN || op == AT) {
    if (sp < 2) return 0;
    Val *b = a; a = &s[sp - 2];
    st->sp--;
    if (op >= ADD && op <= EQ) {
      if (a->n == -1 && b->n == -1) return scalar(op, a->v[0], b->v[0], &a->v[0]);
      if (a->n == -1) {
        int x = a->v[0]; a->n = b->n;
        for (int i = 0; i < b->n; i++) if (!scalar(op, x, b->v[i], &a->v[i])) return 0;
        return 1;
      }
      if (b->n == -1) {
        for (int i = 0; i < a->n; i++) if (!scalar(op, a->v[i], b->v[0], &a->v[i])) return 0;
        return 1;
      }
      if (a->n != b->n) return 0;
      for (int i = 0; i < a->n; i++) if (!scalar(op, a->v[i], b->v[i], &a->v[i])) return 0;
      return 1;
    }
    if (a->n == -1) return 0;
    if (op == KEEP) {
      if (b->n != a->n) return 0;
      int k = 0;
      for (int i = 0; i < b->n; i++) if (b->v[i]) a->v[k++] = a->v[i];
      a->n = k; return 1;
    }
    if (op == JOIN) {
      if (b->n == -1 || a->n + b->n > MAX_LIST) return 0;
      memcpy(a->v + a->n, b->v, sizeof(int) * b->n); a->n += b->n; return 1;
    }
    if (b->n != -1 || b->v[0] < 0) return 0;
    int n = b->v[0];
    if (op == AT) { if (n >= a->n) return 0; a->v[0] = a->v[n]; a->n = -1; return 1; }
    if (n > a->n) n = a->n;
    if (op == TAKE) { a->n = n; return 1; }
    memmove(a->v, a->v + n, sizeof(int) * (a->n - n)); a->n -= n; return 1;
  }
  int n = a->n, *v = a->v;
  if (n == -1) return 0;
  switch (op) {
    case REV: for (int i = 0; i < n / 2; i++) { int t = v[i]; v[i] = v[n-1-i]; v[n-1-i] = t; } return 1;
    case SORT: for (int i = 1; i < n; i++) { int t = v[i], j = i; while (j && v[j-1] > t) { v[j] = v[j-1]; j--; } v[j] = t; } return 1;
    case UNIQ: { int k = 0; for (int i = 0; i < n; i++) { int j = 0; while (j < k && v[j] != v[i]) j++; if (j == k) v[k++] = v[i]; } a->n = k; return 1; }
    case SUM: { int t = 0; for (int i = 0; i < n; i++) t += v[i]; v[0] = t; a->n = -1; return !bad(t); }
    case PROD: { int t = 1; for (int i = 0; i < n; i++) { t *= v[i]; if (bad(t)) return 0; } v[0] = t; a->n = -1; return 1; }
    case LEN: v[0] = n; a->n = -1; return 1;
    case SCANP: for (int i = 1; i < n; i++) { v[i] += v[i-1]; if (bad(v[i])) return 0; } return 1;
    case SCANHI: for (int i = 1; i < n; i++) if (v[i-1] > v[i]) v[i] = v[i-1]; return 1;
    case DELTA: if (n) { for (int i = 0; i + 1 < n; i++) { v[i] = v[i+1] - v[i]; if (bad(v[i])) return 0; } a->n = n - 1; } return 1;
  }
  if (n == 0) return 0;
  int r = v[0];
  switch (op) {
    case MAXW: for (int i = 1; i < n; i++) if (v[i] > r) r = v[i]; break;
    case MINW: for (int i = 1; i < n; i++) if (v[i] < r) r = v[i]; break;
    case HEAD: break;
    case LAST: r = v[n-1]; break;
    default: return 0;
  }
  v[0] = r; a->n = -1;
  return 1;
}

static void load(Stack *st, const int16_t *in, int len) {
  st->sp = 1; st->s[0].n = len;
  for (int i = 0; i < len; i++) st->s[0].v[i] = in[i];
}

static int final_ok(const Stack *st) {
  if (st->sp != 1) return 0;
  const Val *r = &st->s[0];
  int n = r->n == -1 ? 1 : r->n;
  if (n > MAX_OUT_LEN) return 0;
  for (int i = 0; i < n; i++) if (r->v[i] > MAX_OUT || r->v[i] < -MAX_OUT) return 0;
  return 1;
}

// progs[n][width], inputs[n or 1][k][IN_W] -> out[n][k][MAX_OUT_LEN], out_len[n][k]
void run_batch(int n, int width, const int8_t *progs, const int8_t *plen, int k, int shared,
               const int16_t *inputs, const int8_t *in_len, int16_t *out, int8_t *out_len) {
  Stack st;
  for (int p = 0; p < n; p++) for (int e = 0; e < k; e++) {
    int src = shared ? e : p * k + e, dst = p * k + e;
    load(&st, inputs + src * IN_W, in_len[src]);
    int ok = 1;
    for (int t = 0; t < plen[p] && ok; t++) ok = step(&st, progs[p * width + t]);
    if (!ok || !final_ok(&st)) { out_len[dst] = OUT_FAIL; continue; }
    const Val *r = &st.s[0];
    int m = r->n == -1 ? 1 : r->n;
    for (int i = 0; i < m; i++) out[dst * MAX_OUT_LEN + i] = r->v[i];
    out_len[dst] = r->n == -1 ? OUT_INT : r->n;
  }
}

typedef struct {
  int k, depth; int64_t tried, budget;
  const int16_t *want; const int8_t *want_len; int8_t *prog;
} Search;

static int matches(const Search *q, const Stack *st) {
  for (int e = 0; e < q->k; e++) {
    if (st[e].sp != 1) return 0;
    const Val *r = &st[e].s[0];
    if (r->n != q->want_len[e]) return 0;
    int m = r->n == -1 ? 1 : r->n;
    for (int i = 0; i < m; i++) if (r->v[i] != q->want[e * MAX_OUT_LEN + i]) return 0;
  }
  return 1;
}

// 1 = found, 0 = exhausted, -1 = budget spent. Prefixes that already fail are pruned, and only
// complete one-value programs count as tried, so the count flatters brute force.
static int dfs(Search *q, const Stack *st, int d) {
  Stack nx[8];
  for (int op = 0; op < N_WORDS; op++) {
    int ok = 1;
    for (int e = 0; e < q->k && ok; e++) {
      nx[e].sp = st[e].sp;
      memcpy(nx[e].s, st[e].s, sizeof(Val) * st[e].sp);
      ok = step(&nx[e], op);
    }
    if (!ok) continue;
    q->prog[d] = op;
    if (d + 1 == q->depth) {
      if (nx[0].sp != 1) continue;
      q->tried++;
      if (matches(q, nx)) return 1;
      if (q->tried >= q->budget) return -1;
    } else {
      if (nx[0].sp - 1 > q->depth - d - 1) continue;  // cannot shrink to one value in time
      int r = dfs(q, nx, d + 1);
      if (r) return r;
    }
  }
  return 0;
}

// Shortest-first enumeration. Returns program length (0 = not found); *tried = programs tested.
int brute(int k, const int16_t *inputs, const int8_t *in_len, const int16_t *want,
          const int8_t *want_len, int max_depth, int64_t budget, int8_t *prog, int64_t *tried) {
  Stack st[8];
  if (k > 8) return 0;
  for (int e = 0; e < k; e++) load(&st[e], inputs + e * IN_W, in_len[e]);
  Search q = {k, 0, 0, budget, want, want_len, prog};
  for (q.depth = 1; q.depth <= max_depth; q.depth++) {
    int r = dfs(&q, st, 0);
    if (r) { *tried = q.tried; return r == 1 ? q.depth : 0; }
  }
  *tried = q.tried;
  return 0;
}
