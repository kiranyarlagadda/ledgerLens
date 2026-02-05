exports.up = (pgm) => {
  pgm.createTable("import_batches", {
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
    source_type: { type: "text", notNull: true },
    original_filename: { type: "text", notNull: true },
    storage_path: { type: "text", notNull: true },
    file_hash: { type: "text", notNull: true },
    status: { type: "text", notNull: true, default: "pending" },
    stats: { type: "jsonb" },
    error_log: { type: "jsonb" },
    imported_at: { type: "timestamptz" },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
    updated_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.createIndex("import_batches", "account_id");
  pgm.createIndex("import_batches", "created_at");

  pgm.createTable("transfer_groups", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.createTable("transactions", {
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
    posted_date: { type: "date", notNull: true },
    amount_signed: { type: "bigint", notNull: true },
    description_raw: { type: "text", notNull: true },
    normalized_description: { type: "text", notNull: true },
    merchant_name: { type: "text" },
    category_id: { type: "uuid" },
    pending: { type: "boolean", default: false },
    external_txn_id: { type: "text" },
    import_batch_id: {
      type: "uuid",
      references: "import_batches",
      onDelete: "cascade",
    },
    transfer_group_id: {
      type: "uuid",
      references: "transfer_groups",
      onDelete: "set null",
    },
    is_transfer_override: { type: "boolean", default: null },
    notes: { type: "text" },
    fingerprint: { type: "text", notNull: true },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
    updated_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.createIndex("transactions", ["account_id", "posted_date"]);
  pgm.createIndex("transactions", "category_id");
  pgm.createIndex("transactions", "import_batch_id");
  pgm.createIndex("transactions", "merchant_name");
  pgm.addConstraint("transactions", "transactions_account_fingerprint_unique", {
    unique: ["account_id", "fingerprint"],
  });

  pgm.createTable("import_batch_rows", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    import_batch_id: {
      type: "uuid",
      notNull: true,
      references: "import_batches",
      onDelete: "cascade",
    },
    row_index: { type: "integer", notNull: true },
    raw: { type: "jsonb", notNull: true },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.createIndex("import_batch_rows", "import_batch_id");
};

exports.down = (pgm) => {
  pgm.dropTable("import_batch_rows");
  pgm.dropTable("transactions");
  pgm.dropTable("transfer_groups");
  pgm.dropTable("import_batches");
};
