// Execution states for the state-reading policy: random programs with every intermediate state,
// expansion of a state by all words, and network features. The interpreter itself is vm.c.
#include "vm.c"

enum { K = 4, SLOTS = 4, VALS = 8, TOK = SLOTS + 1, VAL_BIG = 200, VAL_SMALL = 201 };
typedef struct { Stack e[K]; } State;  // one stack per shown example

int state_size(void) { return sizeof(State); }

static uint64_t next(uint64_t *s) {  // xorshift64*
  uint64_t x = *s; x ^= x >> 12; x ^= x << 25; x ^= x >> 27; *s = x;
  return x * 2685821657736338717ULL;
}
static int below(uint64_t *s, int n) { return (int)((next(s) >> 32) * (uint64_t)n >> 32); }

static void copy(State *d, const State *s) {
  for (int e = 0; e < K; e++) {
    d->e[e].sp = s->e[e].sp;
    memcpy(d->e[e].s, s->e[e].s, sizeof(Val) * s->e[e].sp);
  }
}
static int step_all(State *s, int op) {
  for (int e = 0; e < K; e++) if (!step(&s->e[e], op)) return 0;
  for (int e = 1; e < K; e++) {  // one program, so the same kinds everywhere
    if (s->e[e].sp != s->e[0].sp) return 0;
  }
  return 1;
}

void start(int n, const int16_t *x, const int8_t *xn, State *out) {
  for (int i = 0; i < n; i++) for (int e = 0; e < K; e++)
    load(&out[i].e[e], x + (i * K + e) * IN_W, xn[i * K + e]);
}

// kind: 0 empty, 1 number, 2 + length for a list. vals: 0 pad, 1..199 for -99..99, 200/201 beyond.
static void put(const Val *v, uint8_t *kind, uint8_t *vals) {
  int n = v->n == -1 ? 1 : v->n;
  *kind = v->n == -1 ? 1 : 2 + v->n;
  for (int i = 0; i < VALS; i++) {
    int x = i < n ? v->v[i] : 0;
    vals[i] = i >= n ? 0 : x > 99 ? VAL_BIG : x < -99 ? VAL_SMALL : x + 100;
  }
}
static void feature(const State *s, const int16_t *y, const int8_t *yn, uint8_t *kind, uint8_t *vals) {
  memset(kind, 0, K * TOK); memset(vals, 0, K * TOK * VALS);
  for (int e = 0; e < K; e++) {
    int sp = s->e[e].sp;
    for (int j = 0; j < SLOTS && j < sp; j++)
      put(&s->e[e].s[sp - 1 - j], &kind[e * TOK + j], &vals[(e * TOK + j) * VALS]);
    Val g; g.n = yn[e];
    for (int i = 0; i < MAX_OUT_LEN; i++) g.v[i] = y[e * MAX_OUT_LEN + i];
    put(&g, &kind[e * TOK + SLOTS], &vals[(e * TOK + SLOTS) * VALS]);
  }
}
void features(int n, const State *s, const int16_t *y, const int8_t *yn, uint8_t *kind, uint8_t *vals) {
  for (int i = 0; i < n; i++)
    feature(&s[i], y + i * K * MAX_OUT_LEN, yn + i * K, kind + i * K * TOK, vals + i * K * TOK * VALS);
}

// Random programs of length len[i] on given inputs. Words that fail are redrawn. ok[i] = 1 when the
// program ends with one valid value on every example.
void random_programs(int n, uint64_t seed, const int16_t *x, const int8_t *xn, const int8_t *len,
                     int8_t *prog, int8_t *ok) {
  uint64_t r = seed * 0x9E3779B97F4A7C15ULL + 1;
  State a, b;
  for (int i = 0; i < n; i++) {
    start(1, x + i * K * IN_W, xn + i * K, &a);
    ok[i] = 1;
    for (int t = 0; t < len[i] && ok[i]; t++) {
      int tries = 0;
      for (; tries < 60; tries++) {
        int op = below(&r, N_WORDS);
        copy(&b, &a);
        if (!step_all(&b, op) || b.e[0].sp - 1 > len[i] - t - 1) continue;
        copy(&a, &b); prog[i * 10 + t] = op;
        break;
      }
      if (tries == 60) ok[i] = 0;
    }
    if (ok[i]) for (int e = 0; e < K; e++) if (!final_ok(&a.e[e])) ok[i] = 0;
  }
}

// Every state before each word of a program, as features; returns the number of rows written.
int trace(int n, const int8_t *prog, const int8_t *len, const int16_t *x, const int8_t *xn,
          uint8_t *kind, uint8_t *vals, int8_t *word, int8_t *left, int16_t *y, int8_t *yn) {
  int row = 0;
  static State st[11];
  for (int i = 0; i < n; i++) {
    start(1, x + i * K * IN_W, xn + i * K, &st[0]);
    int ok = 1;
    for (int t = 0; t < len[i] && ok; t++) { copy(&st[t + 1], &st[t]); ok = step_all(&st[t + 1], prog[i * 10 + t]); }
    for (int e = 0; e < K && ok; e++) ok = final_ok(&st[len[i]].e[e]);
    if (!ok) continue;
    int16_t *gy = y + i * K * MAX_OUT_LEN; int8_t *gn = yn + i * K;
    for (int e = 0; e < K; e++) {
      const Val *v = &st[len[i]].e[e].s[0];
      gn[e] = v->n; int m = v->n == -1 ? 1 : v->n;
      for (int j = 0; j < MAX_OUT_LEN; j++) gy[e * MAX_OUT_LEN + j] = j < m ? v->v[j] : 0;
    }
    for (int t = 0; t < len[i]; t++, row++) {
      feature(&st[t], gy, gn, kind + row * K * TOK, vals + row * K * TOK * VALS);
      word[row] = prog[i * 10 + t]; left[row] = len[i] - t;
    }
  }
  return row;
}

static uint64_t hash(const State *s) {
  uint64_t h = 1469598103934665603ULL;
  for (int e = 0; e < K; e++) {
    h = (h ^ (uint64_t)s->e[e].sp) * 1099511628211ULL;
    for (int j = 0; j < s->e[e].sp; j++) {
      const Val *v = &s->e[e].s[j]; int m = v->n == -1 ? 1 : v->n;
      h = (h ^ (uint64_t)(v->n + 2)) * 1099511628211ULL;
      for (int i = 0; i < m; i++) { h = (h ^ (uint32_t)v->v[i]) * 1099511628211ULL; h ^= h >> 29; }
    }
  }
  return h;
}

// All valid children of n states towards one goal. out must hold n * N_WORDS states.
int expand(int n, const State *s, const int16_t *y, const int8_t *yn, State *out, int *parent,
           int8_t *word, uint64_t *h, int8_t *hit) {
  int m = 0;
  Search q = {K, 0, 0, 0, y, yn, 0};
  for (int i = 0; i < n; i++) for (int op = 0; op < N_WORDS; op++) {
    copy(&out[m], &s[i]);
    if (!step_all(&out[m], op)) continue;
    parent[m] = i; word[m] = op; h[m] = hash(&out[m]); hit[m] = matches(&q, out[m].e);
    m++;
  }
  return m;
}

// Breadth-first search that never visits the same state twice: the strong blind baseline.
// Returns the length of the first fitting program (0 = none within budget executions).
#include <stdlib.h>
int bfs(const int16_t *x, const int8_t *xn, const int16_t *y, const int8_t *yn, int64_t budget,
        int max_len, int8_t *prog, int64_t *runs) {
  int64_t cap = budget + 2, mask = 1; while (mask < cap * 2) mask <<= 1;
  State *q = malloc(cap * sizeof(State)); int *par = malloc(cap * sizeof(int));
  int8_t *op_ = malloc(cap), *dep = malloc(cap); uint64_t *seen = calloc(mask, 8); mask--;
  int64_t head = 0, tail = 1; *runs = 0; int res = 0;
  Search g = {K, 0, 0, 0, y, yn, 0};
  if (q && par && op_ && dep && seen) {
    start(1, x, xn, &q[0]); par[0] = -1; dep[0] = 0;
    while (head < tail && *runs < budget && !res) {
      for (int op = 0; op < N_WORDS && *runs < budget; op++) {
        copy(&q[tail], &q[head]);
        (*runs)++;
        if (!step_all(&q[tail], op)) continue;
        uint64_t h = hash(&q[tail]) | 1; int64_t p = h & mask;
        while (seen[p] && seen[p] != h) p = (p + 1) & mask;
        if (seen[p]) continue;
        seen[p] = h; par[tail] = head; op_[tail] = op; dep[tail] = dep[head] + 1;
        if (matches(&g, q[tail].e)) { res = dep[tail]; int64_t j = tail; for (int d = res - 1; d >= 0; d--) { prog[d] = op_[j]; j = par[j]; } break; }
        if (dep[tail] < max_len && tail + 1 < cap) tail++;
      }
      head++;
    }
  }
  free(q); free(par); free(op_); free(dep); free(seen);
  return res;
}
