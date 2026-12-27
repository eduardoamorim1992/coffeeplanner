/**
 * Banco de mentira para os testes: o pedaço do cliente do Supabase que as
 * notificações usam, com as linhas em memória. Não confere permissões (RLS).
 */
export type Row = Record<string, unknown>;
type Result = { data: unknown; error: { code?: string; message: string } | null; count?: number };

/** Colunas que não se repetem, para o upsert. */
const KEYS: Record<string, string[]> = {
  notification_prefs: ["user_id"],
  notification_devices: ["endpoint"],
  notification_log: ["user_id", "key"],
  notification_snoozes: ["user_id", "task_id"],
};

const comparable = (v: unknown) => (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : v) as number;

const TESTS: Record<string, (a: unknown, b: unknown) => boolean> = {
  eq: (a, b) => a !== null && String(a) === String(b),
  neq: (a, b) => a !== null && String(a) !== String(b),
  gt: (a, b) => a != null && comparable(a) > comparable(b),
  gte: (a, b) => a != null && comparable(a) >= comparable(b),
  lt: (a, b) => a != null && comparable(a) < comparable(b),
  lte: (a, b) => a != null && comparable(a) <= comparable(b),
};

class Query implements PromiseLike<Result> {
  private op: "select" | "upsert" | "update" | "delete" = "select";
  private values: Row[] = [];
  private filters: ((r: Row) => boolean)[] = [];
  private keepOld = false;
  private head = false;
  private one = false;
  private size = Infinity;
  private sort: { by: string; up: boolean } | null = null;

  constructor(
    private db: FakeDb,
    private table: string
  ) {}

  select(_columns?: string, opts?: { head?: boolean }) {
    this.head = Boolean(opts?.head);
    return this;
  }
  upsert(values: Row | Row[], opts?: { ignoreDuplicates?: boolean }) {
    this.op = "upsert";
    this.values = Array.isArray(values) ? values : [values];
    this.keepOld = Boolean(opts?.ignoreDuplicates);
    return this;
  }
  update(values: Row) {
    this.op = "update";
    this.values = [values];
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }

  private where(name: string, column: string, value: unknown) {
    this.filters.push((r) => TESTS[name](r[column] ?? null, value));
    return this;
  }
  eq = (c: string, v: unknown) => this.where("eq", c, v);
  neq = (c: string, v: unknown) => this.where("neq", c, v);
  gt = (c: string, v: unknown) => this.where("gt", c, v);
  gte = (c: string, v: unknown) => this.where("gte", c, v);
  lt = (c: string, v: unknown) => this.where("lt", c, v);
  lte = (c: string, v: unknown) => this.where("lte", c, v);
  is(column: string, value: null) {
    this.filters.push((r) => (r[column] ?? null) === value);
    return this;
  }
  in(column: string, list: unknown[]) {
    this.filters.push((r) => list.map(String).includes(String(r[column])));
    return this;
  }
  /** Só o formato "coluna.operador.valor,…". */
  or(text: string) {
    const parts = text.split(",").map((p) => /^(\w+)\.(\w+)\."?([^"]*)"?$/.exec(p) as RegExpExecArray);
    this.filters.push((r) => parts.some(([, c, name, v]) => TESTS[name](r[c] ?? null, v)));
    return this;
  }
  order(by: string, opts?: { ascending?: boolean }) {
    this.sort ??= { by, up: opts?.ascending !== false };
    return this;
  }
  limit(n: number) {
    this.size = n;
    return this;
  }
  range(from: number, to: number) {
    this.size = from === 0 ? to + 1 : 0;
    return this;
  }
  maybeSingle() {
    this.one = true;
    return this;
  }
  single = () => this.maybeSingle();

  private run(): Result {
    if (this.db.offline) return { data: null, error: { message: "Failed to fetch" } };
    if (this.db.missing.has(this.table)) {
      return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${this.table}'` } };
    }
    this.db.calls.push(`${this.op} ${this.table}`);
    const all = (this.db.tables[this.table] ??= []);
    const found = all.filter((r) => this.filters.every((f) => f(r)));
    let out = found;
    if (this.op === "update") found.forEach((r) => Object.assign(r, this.values[0]));
    if (this.op === "delete") this.db.tables[this.table] = all.filter((r) => !found.includes(r));
    if (this.op === "upsert") {
      const keys = KEYS[this.table] ?? ["id"];
      out = this.values.flatMap((v) => {
        const old = all.find((r) => keys.every((k) => r[k] === v[k]));
        if (old) return this.keepOld ? [] : [Object.assign(old, v)];
        const row = { id: `id-${++this.db.lastId}`, created_at: new Date().toISOString(), ...v };
        all.push(row);
        return [row];
      });
    }
    if (this.sort) {
      const { by, up } = this.sort;
      out = [...out].sort((a, b) => (comparable(a[by]) < comparable(b[by]) ? -1 : 1) * (up ? 1 : -1));
    }
    const rows = out.slice(0, this.size).map((r) => ({ ...r }));
    if (this.head) return { data: null, error: null, count: out.length };
    return { data: this.one ? (rows[0] ?? null) : rows, error: null, count: out.length };
  }

  then<A, B>(ok?: ((v: Result) => A | PromiseLike<A>) | null, ko?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve()
      .then(() => this.run())
      .then(ok, ko);
  }
}

export class FakeDb {
  tables: Record<string, Row[]> = {};
  /** Tabelas que o banco ainda não tem (migração por rodar). */
  missing = new Set<string>();
  offline = false;
  calls: string[] = [];
  lastId = 0;
  rpcs: Record<string, (args: Row) => unknown> = {};
  session: { access_token: string; user: { id: string; email: string } } | null = null;
  private authListeners = new Set<(event: string, session: unknown) => void>();

  reset() {
    this.tables = {};
    this.missing.clear();
    this.offline = false;
    this.calls = [];
    this.rpcs = {};
    this.session = null;
  }

  from = (table: string) => new Query(this, table);
  rpc = async (name: string, args: Row = {}) =>
    this.offline
      ? { data: null, error: { message: "Failed to fetch" } }
      : { data: this.rpcs[name]?.(args) ?? null, error: null };
  auth = {
    getSession: async () => ({ data: { session: this.session } }),
    getUser: async () => ({ data: { user: this.session?.user ?? null }, error: null }),
    onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
      this.authListeners.add(cb);
      return { data: { subscription: { unsubscribe: () => void this.authListeners.delete(cb) } } };
    },
  };
  /** Entrou ou saiu da conta. */
  signal(event: string, session: FakeDb["session"]) {
    this.session = session;
    this.authListeners.forEach((cb) => cb(event, session));
  }
}

/** Um por arquivo de teste. */
export const db = new FakeDb();
