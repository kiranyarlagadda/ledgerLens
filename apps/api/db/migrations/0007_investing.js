exports.up = (pgm) => {
  pgm.createTable("balance_snapshots", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    account_id: {
      type: "uuid",
      notNull: true,
      references: "accounts",
      onDelete: "cascade",
    },
    date: { type: "date", notNull: true },
    balance: { type: "bigint", notNull: true },
    source: { type: "text", notNull: true },
    import_batch_id: {
      type: "uuid",
      references: "import_batches",
      onDelete: "set null",
    },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createIndex("balance_snapshots", ["account_id", "date"]);

  pgm.createTable("investment_holding_snapshots", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    brokerage_account_id: {
      type: "uuid",
      notNull: true,
      references: "accounts",
      onDelete: "cascade",
    },
    as_of_date: { type: "date", notNull: true },
    symbol: { type: "text", notNull: true },
    name: { type: "text" },
    quantity: { type: "numeric", notNull: true },
    price: { type: "bigint" },
    market_value: { type: "bigint", notNull: true },
    cost_basis: { type: "bigint" },
    import_batch_id: {
      type: "uuid",
      references: "import_batches",
      onDelete: "set null",
    },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createIndex("investment_holding_snapshots", [
    "brokerage_account_id",
    "as_of_date",
  ]);

  pgm.createTable("investment_transactions", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    brokerage_account_id: {
      type: "uuid",
      notNull: true,
      references: "accounts",
      onDelete: "cascade",
    },
    date: { type: "date", notNull: true },
    type: { type: "text", notNull: true },
    symbol: { type: "text" },
    quantity: { type: "numeric" },
    amount: { type: "bigint", notNull: true },
    import_batch_id: {
      type: "uuid",
      references: "import_batches",
      onDelete: "set null",
    },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createIndex("investment_transactions", [
    "brokerage_account_id",
    "date",
  ]);
};

exports.down = (pgm) => {
  pgm.dropTable("investment_transactions");
  pgm.dropTable("investment_holding_snapshots");
  pgm.dropTable("balance_snapshots");
};
