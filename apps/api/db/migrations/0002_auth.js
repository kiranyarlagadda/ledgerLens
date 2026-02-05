exports.up = (pgm) => {
  pgm.createExtension("pgcrypto", { ifNotExists: true });

  pgm.createTable("users", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    username: { type: "text", notNull: true, unique: true },
    password_hash: { type: "text", notNull: true },
    is_active: { type: "boolean", notNull: true, default: true },
    last_login_at: { type: "timestamptz" },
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

  pgm.createTable("audit_events", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    event_type: { type: "text", notNull: true },
    actor_user_id: {
      type: "uuid",
      references: "users",
      onDelete: "set null",
    },
    ip: { type: "text" },
    metadata: { type: "jsonb" },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.createIndex("audit_events", "created_at");
};

exports.down = (pgm) => {
  pgm.dropTable("audit_events");
  pgm.dropTable("users");
};
