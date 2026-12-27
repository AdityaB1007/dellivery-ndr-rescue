import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const schema = `
  CREATE TABLE IF NOT EXISTS records (
    kind TEXT NOT NULL, id TEXT NOT NULL, scope TEXT NOT NULL, body TEXT NOT NULL, due BIGINT,
    PRIMARY KEY (kind, id)
  );
  CREATE INDEX IF NOT EXISTS records_scope ON records (kind, scope);
  CREATE INDEX IF NOT EXISTS records_due ON records (kind, due);
`;

function records(query, postgres = false) {
  const decode = row => JSON.parse(row.body);
  return {
    async get(kind, id) {
      const rows = await query('SELECT body FROM records WHERE kind=$1 AND id=$2', [kind, id]);
      return rows.length ? decode(rows[0]) : null;
    },
    async list(kind, scope) {
      const rows = scope === undefined
        ? await query('SELECT body FROM records WHERE kind=$1', [kind])
        : await query('SELECT body FROM records WHERE kind=$1 AND scope=$2', [kind, scope]);
      return rows.map(decode);
    },
    async summary(kind, scope, fields) {
      if (fields.some(field => !/^[A-Za-z][A-Za-z0-9]*$/.test(field))) throw new Error('Invalid projection');
      const projection = fields.map(field => postgres
        ? `CAST(body AS jsonb)->'${field}' AS "${field}"`
        : `json_extract(body, '$.${field}') AS "${field}"`).join(',');
      return scope === undefined
        ? query(`SELECT ${projection} FROM records WHERE kind=$1`, [kind])
        : query(`SELECT ${projection} FROM records WHERE kind=$1 AND scope=$2`, [kind, scope]);
    },
    async due(kind, now, limit = 25) {
      const rows = await query('SELECT body FROM records WHERE kind=$1 AND due<=$2 ORDER BY due,id LIMIT $3', [kind, now, limit]);
      return rows.map(decode);
    },
    async countDue(kind, now) {
      const [row] = await query('SELECT COUNT(*) AS total FROM records WHERE kind=$1 AND due<=$2', [kind, now]);
      return Number(row.total);
    },
    async deleteScoped(kind, scope) {
      await query('DELETE FROM records WHERE kind=$1 AND scope=$2', [kind, scope]);
    },
    async deleteByConversation(kind, tenant, field = 'id') {
      if (!['id', 'shipment'].includes(field)) throw new Error('Invalid cleanup field');
      const column = field === 'id' ? 'id' : postgres
        ? "CAST(body AS jsonb)->>'shipment'"
        : "json_extract(body, '$.shipment')";
      await query(`DELETE FROM records WHERE kind=$1 AND scope IN (SELECT ${column} FROM records WHERE kind='conversation' AND scope=$2)`, [kind, tenant]);
    },
    async put(kind, id, scope, body) {
      await query(`INSERT INTO records (kind,id,scope,body,due) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (kind,id) DO UPDATE SET scope=excluded.scope,body=excluded.body,due=excluded.due`,
      [kind, id, scope, JSON.stringify(body), body.nextAt ?? null]);
      return body;
    }
  };
}

export async function openStore({ url, file = '.data/pilot.sqlite' } = {}) {
  if (url) {
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: url, max: 4, connectionTimeoutMillis: 5000 });
    pool.on('error', () => process.stderr.write('database_idle_connection_lost\n'));
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(73412602)');
      await client.query(schema);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    return {
      async tx(run) {
        const connection = await pool.connect();
        try {
          await connection.query('BEGIN');
          await connection.query('SELECT pg_advisory_xact_lock(73412602)');
          const result = await run(records(async (sql, values) => (await connection.query(sql, values)).rows, true));
          await connection.query('COMMIT');
          return result;
        } catch (error) {
          await connection.query('ROLLBACK').catch(() => {});
          throw error;
        } finally {
          connection.release();
        }
      },
      close: () => pool.end()
    };
  }
  const { DatabaseSync } = await import('node:sqlite');
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=2500; PRAGMA journal_mode=WAL;');
  db.exec(schema);
  let pending = Promise.resolve();
  return {
    tx(run) {
      const transaction = pending.then(async () => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const value = await run(records(async (sql, values) => db.prepare(sql.replace(/\$\d+/g, '?')).all(...values)));
          db.exec('COMMIT');
          return value;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      });
      pending = transaction.catch(() => {});
      return transaction;
    },
    async close() {
      await pending;
      db.close();
    }
  };
}
