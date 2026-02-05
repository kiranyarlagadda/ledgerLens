exports.up = (pgm) => {
  pgm.createTable("accounts", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    user_id: {
      type: "uuid",
      notNull: true,
      references: "users",
      onDelete: "cascade",
    },
    institution: { type: "text", notNull: true },
    account_type: { type: "text", notNull: true },
    name: { type: "text", notNull: true },
    currency: { type: "text", notNull: true, default: "USD" },
    external_id: { type: "text" },
    opened_at: { type: "date" },
    closed_at: { type: "date" },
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

  pgm.createIndex("accounts", "user_id");
  pgm.createIndex("accounts", "institution");
};

exports.down = (pgm) => {
  pgm.dropTable("accounts");
};
