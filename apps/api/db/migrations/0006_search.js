exports.up = (pgm) => {
  pgm.createExtension("pg_trgm", { ifNotExists: true });

  pgm.sql(
    "ALTER TABLE transactions ADD COLUMN description_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(description_raw,'') || ' ' || coalesce(merchant_name,''))) STORED"
  );

  pgm.sql(
    "CREATE INDEX transactions_description_tsv_idx ON transactions USING GIN (description_tsv)"
  );
  pgm.sql(
    "CREATE INDEX transactions_merchant_trgm_idx ON transactions USING GIN (merchant_name gin_trgm_ops)"
  );
};

exports.down = (pgm) => {
  pgm.sql("DROP INDEX IF EXISTS transactions_merchant_trgm_idx");
  pgm.sql("DROP INDEX IF EXISTS transactions_description_tsv_idx");
  pgm.sql("ALTER TABLE transactions DROP COLUMN IF EXISTS description_tsv");
};
