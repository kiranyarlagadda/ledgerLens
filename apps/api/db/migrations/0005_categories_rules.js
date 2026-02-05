exports.up = (pgm) => {
  pgm.createTable("categories", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    name: { type: "text", notNull: true },
    parent_id: { type: "uuid", references: "categories", onDelete: "set null" },
    type: { type: "text", notNull: true },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createIndex("categories", "parent_id");

  pgm.createTable("categorization_rules", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    priority: { type: "integer", notNull: true, default: 100 },
    match_type: { type: "text", notNull: true },
    match_value: { type: "text", notNull: true },
    category_id: { type: "uuid", references: "categories", onDelete: "set null" },
    merchant_override: { type: "text" },
    active: { type: "boolean", notNull: true, default: true },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createIndex("categorization_rules", "priority");

  pgm.createTable("merchants", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    canonical_name: { type: "text", notNull: true, unique: true },
    default_category_id: { type: "uuid", references: "categories", onDelete: "set null" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createTable("merchant_aliases", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    merchant_id: { type: "uuid", notNull: true, references: "merchants", onDelete: "cascade" },
    alias: { type: "text", notNull: true },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createIndex("merchant_aliases", "alias");
};

exports.down = (pgm) => {
  pgm.dropTable("merchant_aliases");
  pgm.dropTable("merchants");
  pgm.dropTable("categorization_rules");
  pgm.dropTable("categories");
};
