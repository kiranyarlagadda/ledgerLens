export async function detectTransfersForBatch(
  client: { query: (text: string, params?: any[]) => Promise<any> },
  importBatchId: string
) {
  const pairs = await client.query(
    `SELECT t1.id AS out_id, t2.id AS in_id
     FROM transactions t1
     JOIN transactions t2
       ON t1.account_id <> t2.account_id
      AND t1.amount_signed < 0
      AND t2.amount_signed > 0
      AND t2.amount_signed = -t1.amount_signed
      AND t2.posted_date BETWEEN t1.posted_date - interval '1 day' AND t1.posted_date + interval '1 day'
      AND t1.transfer_group_id IS NULL
      AND t2.transfer_group_id IS NULL
      AND t1.is_transfer_override IS NULL
      AND t2.is_transfer_override IS NULL
     WHERE (t1.import_batch_id = $1 OR t2.import_batch_id = $1)
     LIMIT 200`,
    [importBatchId]
  );

  const used = new Set<string>();
  for (const pair of pairs.rows) {
    if (used.has(pair.out_id) || used.has(pair.in_id)) {
      continue;
    }
    used.add(pair.out_id);
    used.add(pair.in_id);

    const group = await client.query(
      "INSERT INTO transfer_groups DEFAULT VALUES RETURNING id"
    );
    const groupId = group.rows[0].id;

    await client.query(
      "UPDATE transactions SET transfer_group_id = $1 WHERE id IN ($2, $3)",
      [groupId, pair.out_id, pair.in_id]
    );
  }
}
